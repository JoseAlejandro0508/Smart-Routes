using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Common.Security;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Routing;
using RouteStatus = Smart_Routes.Domain.Enums.RouteStatus;

namespace Smart_Routes.Application.Deliveries.Queries.GetAssignedRoutes;

/// <summary>Lists the approved routes of the current delivery person (RF-13).</summary>
[Authorize(Roles = Roles.DeliveryPerson)]
public record GetAssignedRoutesQuery : IRequest<IReadOnlyList<AssignedRouteDto>>;

/// <summary>An approved route with its orders in visit order.</summary>
/// <param name="RouteId">Route identifier.</param>
/// <param name="ScheduledDate">Scheduled delivery day.</param>
/// <param name="CenterName">Center the route departs from.</param>
/// <param name="Stops">Orders to deliver.</param>
public sealed record AssignedRouteDto(int RouteId, DateOnly ScheduledDate, string CenterName, IReadOnlyList<AssignedStopDto> Stops);

/// <summary>Reads the routes ordered by day.</summary>
public class GetAssignedRoutesQueryHandler : IRequestHandler<GetAssignedRoutesQuery, IReadOnlyList<AssignedRouteDto>>
{
    private readonly IApplicationDbContext _context;
    private readonly IUser _user;

    /// <summary>Creates the handler.</summary>
    public GetAssignedRoutesQueryHandler(IApplicationDbContext context, IUser user)
    {
        _context = context;
        _user = user;
    }

    /// <inheritdoc />
    public async Task<IReadOnlyList<AssignedRouteDto>> Handle(GetAssignedRoutesQuery request, CancellationToken cancellationToken)
    {
        var routes = await _context.Routes
            .AsNoTracking()
            .Include(r => r.DistributionCenter)
            .Include(r => r.RouteStops)
            .Include(r => r.RouteOrders).ThenInclude(ro => ro.Order).ThenInclude(o => o.Stop).ThenInclude(s => s.Zone)
            .Include(r => r.RouteOrders).ThenInclude(ro => ro.DeliveryRecord)
            .Where(r => r.DeliveryPersonId == _user.Id)
            .Where(RouteStatusRules.HasStatus(RouteStatus.Approved))
            .OrderBy(r => r.ScheduledDate)
            .ThenBy(r => r.Id)
            .ToListAsync(cancellationToken);

        return routes.Select(route =>
        {
            var visitOrder = route.RouteStops.ToDictionary(rs => rs.StopId, rs => rs.VisitOrder);

            var stops = route.RouteOrders
                .OrderBy(ro => visitOrder.GetValueOrDefault(ro.Order.StopId, int.MaxValue))
                .ThenByDescending(ro => ro.Order.Priority)
                .ThenBy(ro => ro.Order.DeadlineAt)
                .Select(ro => AssignedStopDto.From(ro.Order, ro.DeliveryRecord))
                .ToList();

            return new AssignedRouteDto(
                route.Id,
                DateOnly.FromDateTime(route.ScheduledDate.Date),
                route.DistributionCenter.Name,
                stops);
        }).ToList();
    }
}
