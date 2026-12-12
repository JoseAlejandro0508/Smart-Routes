using FluentValidation.Results;
using Microsoft.Extensions.Logging;
using Smart_Routes.Application.Common.Exceptions;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Domain.Routing;
using AppValidationException = Smart_Routes.Application.Common.Exceptions.ValidationException;

namespace Smart_Routes.Application.Routes.Services;

/// <summary>
/// Fills a route with orders and stops automatically (RF-07, RF-11).
/// </summary>
/// <remarks>
/// <list type="number">
/// <item>Takes the pending orders of the route's center whose stop is in a zone the center covers
/// and whose deadline is not before the scheduled day, unless the order was rescheduled.</item>
/// <item>Chooses the orders with <see cref="RouteOrderSelector"/>, which applies the balance criterion.</item>
/// <item>Locates the stops on the map (geocoding the address when a stop has no coordinates).</item>
/// <item>Asks the road network for the distance between every pair of points and orders the stops
/// with <see cref="StopSequencer"/>, starting and ending at the center.</item>
/// <item>Saves the orders (<see cref="RouteOrder"/>) and the itinerary (<see cref="RouteStop"/>).</item>
/// </list>
/// </remarks>
public sealed class RouteGenerator : IRouteGenerator
{
    private readonly IApplicationDbContext _context;
    private readonly RouteOrderSelector _selector;
    private readonly RouteCandidateLoader _candidateLoader;
    private readonly StopLocator _stopLocator;
    private readonly RouteItineraryPlanner _planner;
    private readonly IRowLock _rowLock;
    private readonly ILogger<RouteGenerator> _logger;

    /// <summary>Creates the generator.</summary>
    public RouteGenerator(
        IApplicationDbContext context,
        RouteOrderSelector selector,
        RouteCandidateLoader candidateLoader,
        StopLocator stopLocator,
        RouteItineraryPlanner planner,
        IRowLock rowLock,
        ILogger<RouteGenerator> logger)
    {
        _context = context;
        _selector = selector;
        _candidateLoader = candidateLoader;
        _stopLocator = stopLocator;
        _planner = planner;
        _rowLock = rowLock;
        _logger = logger;
    }

    /// <inheritdoc />
    public async Task GenerateAsync(int RouteId, CancellationToken cancellationToken)
    {
        var route = await _context.Routes
            .Include(r => r.DistributionCenter)
            .Include(r => r.BalanceCriterion).ThenInclude(c => c.Parameters)
            .Include(r => r.RouteOrders)
            .FirstOrDefaultAsync(r => r.Id == RouteId, cancellationToken)
            ?? throw new NotFoundException(RouteId.ToString(), nameof(Route));

        if (route.RouteOrders.Count > 0)
        {
            // Already generated: generating again would duplicate orders.
            return;
        }

        var candidates = await _candidateLoader.LoadAsync(route, cancellationToken);
        var selection = _selector.Select(candidates, route.BalanceCriterion.Parameters.ToList());

        if (selection.Selected.Count == 0)
        {
            _context.Routes.Remove(route);
            await _context.SaveChangesAsync(cancellationToken);

            throw new AppValidationException(new[]
            {
                new ValidationFailure(
                    "Orders",
                    "No hay pedidos pendientes en el centro que cumplan el criterio de equilibrio para esa fecha.")
            });
        }

        // Two generations can select the same orders before either saves. They are locked in
        // ascending id order and checked again afterwards: the second one gets a 409, not a duplicate.
        var selectedOrderIds = selection.Selected.Select(c => c.OrderId).Order().ToList();
        await _rowLock.LockOrdersAsync(selectedOrderIds, cancellationToken);

        var taken = await _context.RouteOrders
            .Where(ro =>
                selectedOrderIds.Contains(ro.OrderId) &&
                ro.RouteId != route.Id &&
                ro.DeliveryRecord == null &&
                (ro.Rescheduling == null || ro.Rescheduling.Status != ReschedulingStatus.Resolved) &&
                (!ro.Route.Reviews.Any() ||
                 ro.Route.Reviews.OrderByDescending(r => r.Created).First().Decision != ReviewDecision.Rejected))
            .Select(ro => new { ro.OrderId, ro.RouteId })
            .FirstOrDefaultAsync(cancellationToken);

        if (taken is not null)
        {
            throw new ConflictException($"El pedido {taken.OrderId} ya está asignado a la ruta {taken.RouteId}.");
        }

        var stopIds = selection.Selected.Select(c => c.StopId).Distinct().ToList();
        var stops = await _context.Stops
            .Where(s => stopIds.Contains(s.Id))
            .ToListAsync(cancellationToken);

        await _stopLocator.LocateAsync(stops, cancellationToken);

        var visitOrder = await _planner.PlanAsync(route.DistributionCenter, stops, selection.Selected, cancellationToken);

        var selectedIds = selection.Selected.Select(c => c.OrderId).ToHashSet();
        var orders = await _context.Orders
            .Where(o => selectedIds.Contains(o.Id))
            .ToListAsync(cancellationToken);

        foreach (var order in orders)
        {
            order.Status = OrderStatus.InRoute;
            route.RouteOrders.Add(new RouteOrder { RouteId = route.Id, OrderId = order.Id });
        }

        for (var position = 0; position < visitOrder.Count; position++)
        {
            route.RouteStops.Add(new RouteStop
            {
                RouteId = route.Id,
                StopId = visitOrder[position].Id,
                VisitOrder = position + 1
            });
        }

        await _context.SaveChangesAsync(cancellationToken);

        foreach (var evaluation in selection.Evaluations.Where(e => !e.IsSatisfied))
        {
            _logger.LogInformation(
                "Route {RouteId}: parameter {Metric} {Operator} {Applied} not satisfied (actual {Actual}).",
                route.Id, evaluation.Metric, evaluation.Operator, evaluation.AppliedValue, evaluation.ActualValue);
        }
    }

    /// <inheritdoc />
    public async Task RegenerateAsync(int ReviewId, CancellationToken cancellationToken)
    {
        var review = await _context.Reviews
            .Include(r => r.Route).ThenInclude(r => r.RouteOrders).ThenInclude(ro => ro.Order)
            .Include(r => r.Route).ThenInclude(r => r.RouteOrders).ThenInclude(ro => ro.DeliveryRecord)
            .Include(r => r.Route).ThenInclude(r => r.RouteOrders).ThenInclude(ro => ro.Rescheduling)
            .FirstOrDefaultAsync(r => r.Id == ReviewId, cancellationToken)
            ?? throw new NotFoundException(ReviewId.ToString(), nameof(Review));

        if (review.BalanceCriterioId is null ||
            await _context.Routes.AnyAsync(r => r.OriginReviewId == ReviewId, cancellationToken))
        {
            return;
        }

        var previous = review.Route;

        // The orders of the reviewed route go back to the pool so the new route can take them,
        // except the ones a coordinator already took out of it by resolving their rescheduling.
        foreach (var item in previous.RouteOrders.Where(ro =>
                     ro.DeliveryRecord is null && ro.Rescheduling?.Status != ReschedulingStatus.Resolved))
        {
            item.Order.Status = OrderStatus.Pending;
        }

        var reconfigured = new Route
        {
            ScheduledDate = previous.ScheduledDate,
            GeneratorCoordinatorId = previous.GeneratorCoordinatorId,
            DistributionCenterId = previous.DistributionCenterId,
            DeliveryPersonId = previous.DeliveryPersonId,
            BalanceCriterionId = review.BalanceCriterioId.Value,
            OriginReviewId = review.Id
        };

        _context.Routes.Add(reconfigured);
        await _context.SaveChangesAsync(cancellationToken);

        await GenerateAsync(reconfigured.Id, cancellationToken);
    }
}
