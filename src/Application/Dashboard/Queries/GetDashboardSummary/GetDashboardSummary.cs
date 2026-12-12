using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Common.Security;
using Smart_Routes.Application.Routes;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Domain.Routing;
using RouteStatus = Smart_Routes.Domain.Enums.RouteStatus;

namespace Smart_Routes.Application.Dashboard.Queries.GetDashboardSummary;

/// <summary>Operational KPIs shown on the dashboard home (DASH-01).</summary>
[Authorize(Roles = $"{Roles.Administrator},{Roles.OperationsSupervisor},{Roles.LogisticsCoordinator},{Roles.DeliveryPerson}")]
public record GetDashboardSummaryQuery : IRequest<DashboardSummaryDto>;

/// <summary>Indicators of the dashboard.</summary>
/// <param name="TotalOrders">Orders the user can see, see <see cref="GetDashboardSummaryQueryHandler"/>.</param>
/// <param name="ActiveRoutes">Approved routes visible to the user.</param>
/// <param name="PendingDeliveries">Orders of those routes without a delivery record.</param>
/// <param name="CompletedDeliveries">Orders of those routes recorded as successful.</param>
/// <param name="GeneratedAt">Moment the summary was built (UTC).</param>
public sealed record DashboardSummaryDto(
    int TotalOrders,
    int ActiveRoutes,
    int PendingDeliveries,
    int CompletedDeliveries,
    DateTimeOffset GeneratedAt);

/// <summary>
/// Aggregates the orders and the final routes the user is allowed to see: administrators and
/// supervisors see every center, coordinators the centers they are authorized in and delivery
/// persons their assigned centers and their own routes.
/// </summary>
public class GetDashboardSummaryQueryHandler : IRequestHandler<GetDashboardSummaryQuery, DashboardSummaryDto>
{
    private readonly IApplicationDbContext _context;
    private readonly IUser _user;

    /// <summary>Creates the handler.</summary>
    public GetDashboardSummaryQueryHandler(IApplicationDbContext context, IUser user)
    {
        _context = context;
        _user = user;
    }

    /// <inheritdoc />
    public async Task<DashboardSummaryDto> Handle(GetDashboardSummaryQuery request, CancellationToken cancellationToken)
    {
        // The same rules the delivery reports use: a route counts while its latest review approved
        // it (RouteStatusRules) and only the routes the user may consult (RouteAccess).
        var routes = await _context.Routes
            .AsNoTracking()
            .Where(RouteStatusRules.HasStatus(RouteStatus.Approved))
            .VisibleTo(_user, _context)
            .Select(route => new
            {
                Pending = route.RouteOrders.Count(order => order.DeliveryRecord == null),
                Completed = route.RouteOrders.Count(
                    order => order.DeliveryRecord != null
                        && order.DeliveryRecord.Result == DeliveryResult.Successful)
            })
            .ToListAsync(cancellationToken);

        return new DashboardSummaryDto(
            await VisibleOrders().CountAsync(cancellationToken),
            routes.Count,
            routes.Sum(route => route.Pending),
            routes.Sum(route => route.Completed),
            DateTimeOffset.UtcNow);
    }

    /// <summary>
    /// The orders of the centers the user works with: every center for administrators and
    /// supervisors, the authorized ones for coordinators and the assigned ones for delivery persons.
    /// </summary>
    private IQueryable<Order> VisibleOrders()
    {
        var orders = _context.Orders.AsNoTracking();

        if (HasAnyRole(Roles.Administrator, Roles.OperationsSupervisor))
        {
            return orders;
        }

        if (HasAnyRole(Roles.LogisticsCoordinator))
        {
            return orders.Where(order => _context.CoordinatorCenters.Any(center =>
                center.CoordinatorId == _user.Id
                && center.DistributionCenterId == order.DistributionCenterId));
        }

        return orders.Where(order => _context.DeliveryPersonCenters.Any(center =>
            center.DeliveryPersonId == _user.Id
            && center.DistributionCenterId == order.DistributionCenterId));
    }

    /// <summary>Whether the user has one of the given roles.</summary>
    private bool HasAnyRole(params string[] roles) =>
        _user.Roles?.Any(role => roles.Contains(role)) ?? false;
}
