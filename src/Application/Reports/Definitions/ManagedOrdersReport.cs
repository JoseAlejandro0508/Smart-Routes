using Smart_Routes.Application.Common.Interfaces;

namespace Smart_Routes.Application.Reports.Definitions;

/// <summary>
/// RI-02: in how many final routes each order appears, grouped by center, zone and priority.
/// An order appears in several routes when a delivery is rescheduled.
/// </summary>
public class ManagedOrdersReport : IReport
{
    private readonly IApplicationDbContext _context;
    private readonly IUser _user;

    /// <summary>Creates the report.</summary>
    public ManagedOrdersReport(IApplicationDbContext context, IUser user)
    {
        _context = context;
        _user = user;
    }

    /// <inheritdoc />
    public string Id => "managed-orders";

    /// <inheritdoc />
    public string Title => "Pedidos más gestionados";

    /// <inheritdoc />
    public string Description => "Cantidad de rutas finales en las que aparece cada pedido, por centro, zona y prioridad.";

    /// <inheritdoc />
    public IReadOnlyList<string> Columns { get; } =
        ["Centro", "Zona", "Prioridad", "Pedido", "Descripción", "Rutas finales"];

    /// <inheritdoc />
    public async Task<IReadOnlyList<object[]>> GetRowsAsync(ReportFilter filter, CancellationToken cancellationToken)
    {
        var finalRoutes = _context.FinalRoutesFor(_user, filter);

        // It starts from the orders and counts their routes, so each order has a single row.
        var orders = await _context.Orders
            .AsNoTracking()
            .Select(o => new
            {
                o.Id,
                o.Description,
                o.Priority,
                CenterName = o.DistributionCenter.Name,
                ZoneName = o.Stop.Zone.Name,
                RouteCount = o.RouteOrders.Count(ro => finalRoutes.Any(r => r.Id == ro.RouteId))
            })
            .Where(o => o.RouteCount > 0)
            .ToListAsync(cancellationToken);

        return orders
            .OrderBy(o => o.CenterName)
            .ThenBy(o => o.ZoneName)
            .ThenByDescending(o => o.Priority)
            .ThenByDescending(o => o.RouteCount)
            .ThenBy(o => o.Id)
            .Select(o => (object[])
            [
                o.CenterName,
                o.ZoneName,
                ReportText.Of(o.Priority),
                o.Id,
                o.Description,
                o.RouteCount
            ])
            .ToList();
    }
}
