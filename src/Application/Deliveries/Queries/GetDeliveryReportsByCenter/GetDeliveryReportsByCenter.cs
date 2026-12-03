using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Common.Security;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Domain.Routing;
using RouteStatus = Smart_Routes.Domain.Enums.RouteStatus;

namespace Smart_Routes.Application.Deliveries.Queries.GetDeliveryReportsByCenter;

/// <summary>
/// Summarizes the deliveries of the approved routes by center. Administrators and supervisors see every center,
/// coordinators the centers they are authorized in, and delivery persons only their own routes.
/// </summary>
[Authorize(Roles = $"{Roles.Administrator},{Roles.OperationsSupervisor},{Roles.LogisticsCoordinator},{Roles.DeliveryPerson}")]
public record GetDeliveryReportsByCenterQuery : IRequest<IReadOnlyList<DeliveryCenterReportDto>>;

/// <summary>Delivery totals of a center.</summary>
/// <param name="DistributionCenterId">Center identifier.</param>
/// <param name="CenterName">Center name.</param>
/// <param name="ApprovedRoutes">Number of approved routes.</param>
/// <param name="TotalStops">Number of orders in those routes.</param>
/// <param name="SuccessfulDeliveries">Orders delivered, on time or late.</param>
/// <param name="OnTimeDeliveries">Orders delivered before their deadline.</param>
/// <param name="FailedDeliveries">Failed attempts.</param>
/// <param name="PendingDeliveries">Orders without a delivery record.</param>
public sealed record DeliveryCenterReportDto(
    int DistributionCenterId,
    string CenterName,
    int ApprovedRoutes,
    int TotalStops,
    int SuccessfulDeliveries,
    int OnTimeDeliveries,
    int FailedDeliveries,
    int PendingDeliveries);

/// <summary>Filters the routes by the role of the user and groups their deliveries.</summary>
public class GetDeliveryReportsByCenterQueryHandler
    : IRequestHandler<GetDeliveryReportsByCenterQuery, IReadOnlyList<DeliveryCenterReportDto>>
{
    private readonly IApplicationDbContext _context;
    private readonly IUser _user;

    /// <summary>Creates the handler.</summary>
    public GetDeliveryReportsByCenterQueryHandler(IApplicationDbContext context, IUser user)
    {
        _context = context;
        _user = user;
    }

    /// <inheritdoc />
    public async Task<IReadOnlyList<DeliveryCenterReportDto>> Handle(
        GetDeliveryReportsByCenterQuery request,
        CancellationToken cancellationToken)
    {
        var query = _context.Routes
            .AsNoTracking()
            .Where(RouteStatusRules.HasStatus(RouteStatus.Approved));

        if (!HasRole(Roles.Administrator) && !HasRole(Roles.OperationsSupervisor))
        {
            query = HasRole(Roles.LogisticsCoordinator)
                ? query.Where(r => _context.CoordinatorCenters.Any(
                    cc => cc.CoordinatorId == _user.Id && cc.DistributionCenterId == r.DistributionCenterId))
                : query.Where(r => r.DeliveryPersonId == _user.Id);
        }

        var routes = await query
            .Select(r => new
            {
                r.DistributionCenterId,
                CenterName = r.DistributionCenter.Name,
                Orders = r.RouteOrders.Select(ro => new { ro.Order.DeadlineAt, ro.DeliveryRecord }).ToList()
            })
            .ToListAsync(cancellationToken);

        return routes
            .GroupBy(r => new { r.DistributionCenterId, r.CenterName })
            .Select(center =>
            {
                var orders = center.SelectMany(r => r.Orders).ToList();

                return new DeliveryCenterReportDto(
                    center.Key.DistributionCenterId,
                    center.Key.CenterName,
                    center.Count(),
                    orders.Count,
                    orders.Count(o => o.DeliveryRecord?.Result == DeliveryResult.Successful),
                    orders.Count(o => o.DeliveryRecord is not null &&
                        DeliveryRules.IsOnTime(o.DeliveryRecord.Result, o.DeliveryRecord.DeliveredAt, o.DeadlineAt)),
                    orders.Count(o => o.DeliveryRecord?.Result == DeliveryResult.Failed),
                    orders.Count(o => o.DeliveryRecord is null));
            })
            .OrderBy(report => report.CenterName)
            .ToList();
    }

    private bool HasRole(string role) => _user.Roles?.Contains(role) ?? false;
}
