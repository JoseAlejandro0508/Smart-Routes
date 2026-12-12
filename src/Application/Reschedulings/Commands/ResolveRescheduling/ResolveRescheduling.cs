using Smart_Routes.Application.Common.Exceptions;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Common.Security;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;

namespace Smart_Routes.Application.Reschedulings.Commands.ResolveRescheduling;

/// <summary>Saves the manual result of a rescheduling request (RF-15).</summary>
[Authorize(Roles = Roles.LogisticsCoordinator)]
public record ResolveReschedulingCommand : IRequest<ReschedulingDto>
{
    /// <summary>Request to resolve; taken from the URL.</summary>
    public int Id { get; init; }

    /// <summary>Result chosen by the coordinator. Nullable so that leaving it out is an error and not the first value.</summary>
    public ManualResolution? ManualResult { get; init; }
}

/// <summary>Validates the result.</summary>
public class ResolveReschedulingCommandValidator : AbstractValidator<ResolveReschedulingCommand>
{
    public ResolveReschedulingCommandValidator()
    {
        RuleFor(x => x.Id).GreaterThan(0);
        RuleFor(x => x.ManualResult).NotNull().IsInEnum();
    }
}

/// <summary>Closes the request and frees the order for other routes, or leaves it in the warehouse.</summary>
public class ResolveReschedulingCommandHandler : IRequestHandler<ResolveReschedulingCommand, ReschedulingDto>
{
    private readonly IApplicationDbContext _context;
    private readonly IUser _user;
    private readonly IIdentityService _identityService;
    private readonly ITransactionRunner _transactions;
    private readonly IRowLock _rowLock;
    private readonly TimeProvider _timeProvider;

    /// <summary>Creates the handler.</summary>
    public ResolveReschedulingCommandHandler(
        IApplicationDbContext context,
        IUser user,
        IIdentityService identityService,
        ITransactionRunner transactions,
        IRowLock rowLock,
        TimeProvider timeProvider)
    {
        _context = context;
        _user = user;
        _identityService = identityService;
        _transactions = transactions;
        _rowLock = rowLock;
        _timeProvider = timeProvider;
    }

    /// <inheritdoc />
    public async Task<ReschedulingDto> Handle(ResolveReschedulingCommand request, CancellationToken cancellationToken)
    {
        return await _transactions.ExecuteAsync(async ct =>
        {
            // Lock targets are read first, then every decision is taken with the rows locked.
            var target = await _context.Reschedulings
                .AsNoTracking()
                .Where(r => r.Id == request.Id)
                .Select(r => new { r.RouteId, r.OrderId })
                .FirstOrDefaultAsync(ct)
                ?? throw new NotFoundException(request.Id.ToString(), nameof(Rescheduling));

            // Documented lock order: route, order, rescheduling.
            await _rowLock.LockRoutesAsync([target.RouteId], ct);
            await _rowLock.LockOrdersAsync([target.OrderId], ct);
            await _rowLock.LockReschedulingsAsync([request.Id], ct);

            var rescheduling = await _context.Reschedulings
                .Include(r => r.RouteOrder).ThenInclude(ro => ro.Order)
                .FirstOrDefaultAsync(r => r.Id == request.Id, ct)
                ?? throw new NotFoundException(request.Id.ToString(), nameof(Rescheduling));

            if (rescheduling.ResolverCoordinatorId != _user.Id)
            {
                throw new ForbiddenAccessException();
            }

            if (rescheduling.Status == ReschedulingStatus.Resolved)
            {
                throw new ConflictException("La solicitud ya fue resuelta.");
            }

            rescheduling.Status = ReschedulingStatus.Resolved;
            rescheduling.ManualResult = request.ManualResult;
            rescheduling.ResolutionDate = _timeProvider.GetUtcNow();

            // The order keeps its place in the old route, so its history is not lost. Once pending again,
            // the route generator can include it in another route.
            var order = rescheduling.RouteOrder.Order;

            // If the approval of the route was revoked and it was rebuilt, the order may already be in the new one.
            var alreadyInLaterRoute = await _context.RouteOrders.AnyAsync(
                ro => ro.OrderId == rescheduling.OrderId && ro.RouteId > rescheduling.RouteId, ct);
            if (!alreadyInLaterRoute)
            {
                order.Status = request.ManualResult == ManualResolution.ReturnedToWarehouse ? OrderStatus.Returned : OrderStatus.Pending;
            }

            await _context.SaveChangesAsync(ct);

            var names = await _identityService.GetFullNamesAsync([rescheduling.ResolverCoordinatorId], ct);
            return ReschedulingDto.From(rescheduling, order, names);
        }, cancellationToken);
    }
}
