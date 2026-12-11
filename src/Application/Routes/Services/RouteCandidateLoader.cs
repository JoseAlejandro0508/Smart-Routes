using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Domain.Routing;

namespace Smart_Routes.Application.Routes.Services;

/// <summary>
/// Loads the orders that can be added to a route (RF-07, RF-11):
/// pending orders of the route's center whose stop is in a zone the center covers and whose
/// deadline is not before the scheduled day, unless the order was rescheduled; it also excludes
/// orders already delivered and orders taken by another active route (single current order, 3.2).
/// </summary>
public sealed class RouteCandidateLoader
{
    private readonly IApplicationDbContext _context;

    /// <summary>Creates the loader.</summary>
    /// <param name="context">Database context.</param>
    public RouteCandidateLoader(IApplicationDbContext context)
    {
        _context = context;
    }

    /// <summary>Loads the candidates of a route.</summary>
    /// <param name="route">Route being generated.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The orders that may be added, with the data the selection needs.</returns>
    public async Task<List<RouteCandidate>> LoadAsync(Route route, CancellationToken cancellationToken)
    {
        var coveredZoneIds = await _context.CenterZones
            .Where(cz => cz.DistributionCenterId == route.DistributionCenterId)
            .Select(cz => cz.ZoneId)
            .ToListAsync(cancellationToken);

        var scheduledDayStart = new DateTimeOffset(route.ScheduledDate.Date, route.ScheduledDate.Offset);

        return await _context.Orders
            .Where(o => o.DistributionCenterId == route.DistributionCenterId &&
                        o.Status == OrderStatus.Pending &&
                        // A rescheduled order can go out after its deadline; it will count as late (RF-15).
                        (o.DeadlineAt >= scheduledDayStart ||
                         o.RouteOrders.Any(ro => ro.Rescheduling != null && ro.Rescheduling.Status == ReschedulingStatus.Resolved)) &&
                        coveredZoneIds.Contains(o.Stop.ZoneId) &&
                        // Already delivered in some route.
                        !o.RouteOrders.Any(ro => ro.DeliveryRecord != null && ro.DeliveryRecord.Result == DeliveryResult.Successful) &&
                        // Single current order (3.2): not in another active route, that is, a route without reviews
                        // or whose latest review is not a rejection, where it has no delivery record yet.
                        // A resolved rescheduling also takes the order out of that route.
                        !o.RouteOrders.Any(ro =>
                            ro.RouteId != route.Id &&
                            ro.DeliveryRecord == null &&
                            (ro.Rescheduling == null || ro.Rescheduling.Status != ReschedulingStatus.Resolved) &&
                            (!ro.Route.Reviews.Any() ||
                             ro.Route.Reviews.OrderByDescending(r => r.Created).First().Decision != ReviewDecision.Rejected)))
            .Select(o => new RouteCandidate(
                o.Id,
                o.StopId,
                o.Stop.ZoneId,
                o.WeightKg,
                o.DeliveryType,
                o.Priority,
                o.DeadlineAt))
            .ToListAsync(cancellationToken);
    }
}
