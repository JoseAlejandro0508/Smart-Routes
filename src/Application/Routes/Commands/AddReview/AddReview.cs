using FluentValidation.Results;
using Smart_Routes.Application.BalanceCriterions;
using Smart_Routes.Application.Common.Exceptions;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Common.Models;
using Smart_Routes.Application.Common.Security;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Domain.Routing;
using AppValidationException = Smart_Routes.Application.Common.Exceptions.ValidationException;
using RouteStatus = Smart_Routes.Domain.Enums.RouteStatus;

namespace Smart_Routes.Application.Routes.Commands.AddReview;

[Authorize(Roles = $"{Roles.OperationsSupervisor}")]
public record AddReviewCommand : IRequest
{
    public required ReviewDecision Decision { get; init; }
    public string? Observations { get; init; }
    public int RouteId { get; init; }
    public BalanceCriterionRequestDto? BalanceCriteria { get; init; }
    public int? BalanceCritertiaId { get; init; }
}

public class AddReviewCommandHandler : IRequestHandler<AddReviewCommand>
{
    private readonly IApplicationDbContext _context;
    private readonly IUser _user;
    private readonly ITransactionRunner _transactions;
    private readonly IRowLock _rowLock;
    public readonly IRouteGenerator _routeGenerator;

    public AddReviewCommandHandler(
        IApplicationDbContext context,
        IUser user,
        ITransactionRunner transactions,
        IRowLock rowLock,
        IRouteGenerator routeGenerator)
    {
        _context = context;
        _user = user;
        _transactions = transactions;
        _rowLock = rowLock;
        _routeGenerator = routeGenerator;
    }

    public async Task Handle(AddReviewCommand request, CancellationToken cancellationToken)
    {
        await _transactions.ExecuteAsync(async ct =>
        {
            // Serializes two supervisors reviewing the same route at the same time.
            await _rowLock.LockRoutesAsync([request.RouteId], ct);

            var route = await _context.Routes
                .Include(r => r.Reviews)
                .FirstOrDefaultAsync(r => r.Id == request.RouteId, ct)
                ?? throw new NotFoundException(nameof(Route), request.RouteId.ToString());

            var indicatesCriterion = request.BalanceCritertiaId != null || request.BalanceCriteria != null;
            if (indicatesCriterion && request.Decision == ReviewDecision.Approved)
            {
                throw Invalid(nameof(request.Decision), "Una revisión aprobada no puede indicar parámetros de re-confección.");
            }

            // RF-10 (issue #14): the route cannot be reviewed again once it is being executed
            // or after a review already produced a rebuilt route.
            var started = await _context.DeliveryRecords.AnyAsync(d => d.RouteId == route.Id, ct);
            var rebuilt = await _context.Routes.AnyAsync(
                r => r.OriginReviewId != null && r.OriginReview!.RouteId == route.Id,
                ct);
            if (started || rebuilt)
            {
                throw new ConflictException("La ruta ya tiene entregas o una ruta reconfeccionada: no admite más revisiones.");
            }

            int? finalBalanceCriterionId = null;
            if (request.BalanceCritertiaId != null)
            {
                var balanceCriterion = await _context.BalanceCriteria.FindAsync(new object[] { request.BalanceCritertiaId }, ct);
                if (balanceCriterion == null)
                {
                    throw new NotFoundException(nameof(BalanceCriterion), request.BalanceCritertiaId.Value.ToString());
                }

                finalBalanceCriterionId = request.BalanceCritertiaId;
            }
            else if (request.BalanceCriteria is not null)
            {
                // The supervisor defines a new criterion for the re-confection. It has no coordinator
                // author, so it is stored like a predefined criterion and can be reused.
                var newCriterion = BalanceCriterionBuilder.Build(
                    request.BalanceCriteria.Name,
                    request.BalanceCriteria.Description,
                    request.BalanceCriteria.CustomBalancedParameters,
                    authorCoordinatorId: null);

                await _context.BalanceCriteria.AddAsync(newCriterion, ct);
                await _context.SaveChangesAsync(ct);
                finalBalanceCriterionId = newCriterion.Id;
            }

            // RF-17 (issue #16): an approval assigns the delivery person for the day, so it must be
            // assigned to the center and cannot have another approved route that same day.
            if (request.Decision == ReviewDecision.Approved)
            {
                if (route.DeliveryPersonId is null)
                {
                    throw new ConflictException("La ruta no tiene repartidor asignado.");
                }

                await _rowLock.LockDeliveryPersonsAsync([route.DeliveryPersonId], ct);

                var assigned = await _context.DeliveryPersonCenters.AnyAsync(
                    dpc => dpc.DeliveryPersonId == route.DeliveryPersonId &&
                           dpc.DistributionCenterId == route.DistributionCenterId,
                    ct);
                if (!assigned)
                {
                    throw new ConflictException("El repartidor no está asignado al centro de la ruta.");
                }

                var anotherApprovedRoute = await _context.Routes
                    .Where(r => r.Id != route.Id && r.DeliveryPersonId == route.DeliveryPersonId)
                    .Where(RouteStatusRules.HasStatus(RouteStatus.Approved))
                    .AnyAsync(r => r.ScheduledDate.Date == route.ScheduledDate.Date, ct);
                if (anotherApprovedRoute)
                {
                    throw new ConflictException("El repartidor ya tiene otra ruta aprobada para esa fecha.");
                }
            }

            var review = new Review
            {
                Decision = request.Decision,
                Observations = request.Observations,
                RouteId = request.RouteId,
                SupervisorId = _user!.Id!,
                BalanceCriterioId = finalBalanceCriterionId
            };

            await _context.Reviews.AddAsync(review, ct);
            await _context.SaveChangesAsync(ct);

            if (review.BalanceCriterioId != null)
            {
                await _routeGenerator.RegenerateAsync(review.Id, ct);
            }

            return true;
        }, cancellationToken);
    }

    private static AppValidationException Invalid(string property, string message) =>
        new(new[] { new ValidationFailure(property, message) });
}
