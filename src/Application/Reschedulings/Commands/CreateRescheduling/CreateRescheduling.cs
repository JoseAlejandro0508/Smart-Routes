using FluentValidation.Results;
using Smart_Routes.Application.Common.Exceptions;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Common.Security;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Domain.Routing;
using AppValidationException = Smart_Routes.Application.Common.Exceptions.ValidationException;
using RouteStatus = Smart_Routes.Domain.Enums.RouteStatus;

namespace Smart_Routes.Application.Reschedulings.Commands.CreateRescheduling;

/// <summary>Asks a coordinator to reschedule an order of a route of the current delivery person (RF-14).</summary>
[Authorize(Roles = Roles.DeliveryPerson)]
public record CreateReschedulingCommand : IRequest<ReschedulingDto>
{
    /// <summary>Route of the order.</summary>
    public int RouteId { get; init; }

    /// <summary>Order to reschedule.</summary>
    public int OrderId { get; init; }

    /// <summary>Why the order cannot be delivered as planned.</summary>
    public string Reason { get; init; } = string.Empty;

    /// <summary>Coordinator in charge of the request, authorized in the center of the route.</summary>
    public string ResolverCoordinatorId { get; init; } = string.Empty;
}

/// <summary>Checks the route, the previous delivery record and the coordinator, and saves the request.</summary>
public class CreateReschedulingCommandHandler : IRequestHandler<CreateReschedulingCommand, ReschedulingDto>
{
    private readonly IApplicationDbContext _context;
    private readonly IUser _user;
    private readonly IIdentityService _identityService;
    private readonly ITransactionRunner _transactions;
    private readonly IRowLock _rowLock;
    private readonly TimeProvider _timeProvider;

    /// <summary>Creates the handler.</summary>
    public CreateReschedulingCommandHandler(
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
    public async Task<ReschedulingDto> Handle(CreateReschedulingCommand request, CancellationToken cancellationToken)
    {
        return await _transactions.ExecuteAsync(async ct =>
        {
            // Lock targets first; every decision is taken with the rows locked. Documented order:
            // route, then order.
            var exists = await _context.RouteOrders.AsNoTracking().AnyAsync(
                ro => ro.RouteId == request.RouteId && ro.OrderId == request.OrderId,
                ct);
            if (!exists)
            {
                throw new NotFoundException(request.OrderId.ToString(), nameof(Order));
            }

            await _rowLock.LockRoutesAsync([request.RouteId], ct);
            await _rowLock.LockOrdersAsync([request.OrderId], ct);

            var route = await _context.Routes
                .AsNoTracking()
                .Include(r => r.Reviews)
                .FirstOrDefaultAsync(r => r.Id == request.RouteId, ct)
                ?? throw new NotFoundException(request.RouteId.ToString(), nameof(Route));

            if (route.DeliveryPersonId != _user.Id)
            {
                throw new ForbiddenAccessException();
            }

            var routeOrder = await _context.RouteOrders
                .AsNoTracking()
                .Include(ro => ro.Order)
                .Include(ro => ro.DeliveryRecord)
                .Include(ro => ro.Rescheduling)
                .FirstOrDefaultAsync(ro => ro.RouteId == request.RouteId && ro.OrderId == request.OrderId, ct)
                ?? throw new NotFoundException(request.OrderId.ToString(), nameof(Order));

            if (routeOrder.Rescheduling is not null)
            {
                throw AlreadyRequested();
            }

            if (RouteStatusRules.From(route.Reviews) != RouteStatus.Approved)
            {
                throw Invalid(nameof(request.RouteId), "Solo se pueden reprogramar pedidos de rutas aprobadas.");
            }

            if (routeOrder.DeliveryRecord?.Result == DeliveryResult.Successful)
            {
                throw Invalid(nameof(request.OrderId), "El pedido ya fue entregado.");
            }

            var authorized = await _context.CoordinatorCenters.AnyAsync(
                cc => cc.CoordinatorId == request.ResolverCoordinatorId && cc.DistributionCenterId == route.DistributionCenterId,
                ct);
            if (!authorized)
            {
                throw Invalid(nameof(request.ResolverCoordinatorId), "El coordinador no está autorizado en el centro de la ruta.");
            }

            var rescheduling = new Rescheduling
            {
                RouteId = request.RouteId,
                OrderId = request.OrderId,
                Reason = request.Reason.Trim(),
                RequestDate = _timeProvider.GetUtcNow(),
                Status = ReschedulingStatus.Pending,
                ResolverCoordinatorId = request.ResolverCoordinatorId
            };
            _context.Reschedulings.Add(rescheduling);

            try
            {
                await _context.SaveChangesAsync(ct);
            }
            catch (DbUpdateException)
            {
                // Belt and braces: a direct SQL insert can still race with the unique index.
                if (await _context.Reschedulings.AsNoTracking().AnyAsync(
                        r => r.RouteId == request.RouteId && r.OrderId == request.OrderId, ct))
                {
                    throw AlreadyRequested();
                }

                throw;
            }

            var names = await _identityService.GetFullNamesAsync([rescheduling.ResolverCoordinatorId], ct);
            return ReschedulingDto.From(rescheduling, routeOrder.Order, names);
        }, cancellationToken);
    }

    private static ConflictException AlreadyRequested() =>
        new("Ya existe una solicitud de reprogramación para este pedido en la ruta.");

    private static AppValidationException Invalid(string property, string message) =>
        new(new[] { new ValidationFailure(property, message) });
}
