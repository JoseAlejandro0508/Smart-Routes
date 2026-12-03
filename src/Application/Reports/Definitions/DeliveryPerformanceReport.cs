using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Domain.Routing;

namespace Smart_Routes.Application.Reports.Definitions;

/// <summary>
/// RI-04: on-time delivery rate of each delivery person by order priority, over the final routes they execute.
/// An order without a delivery record counts as assigned but not as on time.
/// </summary>
public class DeliveryPerformanceReport : IReport
{
    private readonly IApplicationDbContext _context;
    private readonly IUser _user;
    private readonly IIdentityService _identityService;

    /// <summary>Creates the report.</summary>
    public DeliveryPerformanceReport(IApplicationDbContext context, IUser user, IIdentityService identityService)
    {
        _context = context;
        _user = user;
        _identityService = identityService;
    }

    /// <inheritdoc />
    public string Id => "delivery-performance";

    /// <inheritdoc />
    public string Title => "Desempeño de repartidores por prioridad";

    /// <inheritdoc />
    public string Description => "Pedidos asignados, entregados a tiempo y tasa de entrega a tiempo de cada repartidor, por prioridad.";

    /// <inheritdoc />
    public IReadOnlyList<string> Columns { get; } =
        ["Repartidor", "Centro", "Prioridad", "Pedidos asignados", "Entregados a tiempo", "Tasa a tiempo (%)"];

    /// <inheritdoc />
    public async Task<IReadOnlyList<object[]>> GetRowsAsync(ReportFilter filter, CancellationToken cancellationToken)
    {
        var orders = await _context.FinalRoutesFor(_user, filter)
            .Where(r => r.DeliveryPersonId != null)
            .SelectMany(r => r.RouteOrders, (r, ro) => new
            {
                DeliveryPersonId = r.DeliveryPersonId!,
                CenterName = r.DistributionCenter.Name,
                ro.Order.Priority,
                ro.Order.DeadlineAt,
                ro.DeliveryRecord
            })
            .ToListAsync(cancellationToken);

        var names = await _identityService.GetFullNamesAsync(
            orders.Select(o => o.DeliveryPersonId).Distinct().ToList(), cancellationToken);

        return orders
            .GroupBy(o => new { o.DeliveryPersonId, o.Priority })
            .Select(group =>
            {
                var assigned = group.Count();
                var onTime = group.Count(o => DeliveryRules.IsOnTime(o.DeliveryRecord, o.DeadlineAt));

                return new
                {
                    group.Key.DeliveryPersonId,
                    Name = names.GetValueOrDefault(group.Key.DeliveryPersonId, group.Key.DeliveryPersonId),
                    // The rate is per delivery person, so someone who works in two centers has both in the same row.
                    Centers = string.Join(", ", group.Select(o => o.CenterName).Distinct().Order()),
                    group.Key.Priority,
                    Assigned = assigned,
                    OnTime = onTime,
                    Rate = Math.Round(100m * onTime / assigned, 1)
                };
            })
            .OrderBy(p => p.Name)
            .ThenBy(p => p.DeliveryPersonId)
            .ThenByDescending(p => p.Priority)
            .Select(p => (object[])[p.Name, p.Centers, ReportText.Of(p.Priority), p.Assigned, p.OnTime, p.Rate])
            .ToList();
    }
}
