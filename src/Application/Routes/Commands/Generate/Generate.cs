using Smart_Routes.Application.Common.Exceptions;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Common.Models;
using Smart_Routes.Application.Common.Security;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Entities;

namespace Smart_Routes.Application.Routes.Commands.Generate;

[Authorize(Roles = $"{Roles.LogisticsCoordinator}")]
public record GenerateCommand : IRequest<GeneratedRouteDto>
{
    public required DateTimeOffset ScheduledDate { get; init; }

    public required string DeliveryPersonId { get; init; }
    public required int DistributionCenterId { get; init; }
    public required int BalanceCriterionId { get; init; }
}

public class GenerateCommandHandler : IRequestHandler<GenerateCommand, GeneratedRouteDto>
{
    private readonly IApplicationDbContext _context;
    private readonly IRouteGenerator _routeGenerator;
    private readonly IUser _currentUser;
    private readonly ITransactionRunner _transactions;
    private readonly IRowLock _rowLock;

    public GenerateCommandHandler(
        IApplicationDbContext context,
        IRouteGenerator routeGenerator,
        IUser currentUser,
        ITransactionRunner transactions,
        IRowLock rowLock)
    {
        _context = context;
        _routeGenerator = routeGenerator;
        _currentUser = currentUser;
        _transactions = transactions;
        _rowLock = rowLock;
    }

    public async Task<GeneratedRouteDto> Handle(GenerateCommand request, CancellationToken cancellationToken)
    {
        return await _transactions.ExecuteAsync(async ct =>
        {
            // The generator locks the selected orders afterwards; this is the documented order
            // (delivery person, then orders) so two generations cannot deadlock.
            await _rowLock.LockDeliveryPersonsAsync([request.DeliveryPersonId], ct);

            var coordinatorAuthorized = await _context.CoordinatorCenters.AnyAsync(
                cc => cc.CoordinatorId == _currentUser.Id &&
                      cc.DistributionCenterId == request.DistributionCenterId,
                ct);
            if (!coordinatorAuthorized)
            {
                throw new ForbiddenAccessException();
            }

            var deliveryPersonAssigned = await _context.DeliveryPersonCenters.AnyAsync(
                dpc => dpc.DeliveryPersonId == request.DeliveryPersonId &&
                       dpc.DistributionCenterId == request.DistributionCenterId,
                ct);
            if (!deliveryPersonAssigned)
            {
                throw new ConflictException("El repartidor no está asignado al centro de la ruta.");
            }

            var route = new Route
            {
                ScheduledDate = request.ScheduledDate,
                GeneratorCoordinatorId = _currentUser.Id!,
                DeliveryPersonId = request.DeliveryPersonId,
                DistributionCenterId = request.DistributionCenterId,
                BalanceCriterionId = request.BalanceCriterionId
            };

            _context.Routes.Add(route);
            await _context.SaveChangesAsync(ct);
            await _routeGenerator.GenerateAsync(route.Id, ct);

            var updatedRoute = await _context.Routes
                .Include(r => r.RouteOrders).ThenInclude(ro => ro.Order).ThenInclude(o => o.Stop)
                .Include(r => r.BalanceCriterion).ThenInclude(bc => bc.Parameters)
                .Include(r => r.RouteStops).ThenInclude(rs => rs.Stop)
                .FirstOrDefaultAsync(r => r.Id == route.Id, ct);

            var stops = updatedRoute!.RouteStops.OrderBy(r => r.VisitOrder).Select(rs => rs.Stop).ToList();
            var ordersOrdered = new List<RouteOrderDto>();
            foreach (var stop in stops)
            {
                var orders = updatedRoute.RouteOrders
                    .Where(ro => ro.Order.StopId == stop.Id)
                    .Select(ro => RouteOrderDto.From(ro.Order))
                    .ToList();
                ordersOrdered.AddRange(orders);
            }

            return new GeneratedRouteDto(route.Id, ordersOrdered);
        }, cancellationToken);
    }
}
