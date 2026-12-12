using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Domain.Routing;

namespace Smart_Routes.Application.Reports.Definitions;

/// <summary>
/// RI-06: priority and delivery performance. The report stacks three analyses over the final routes
/// the user can see:
/// the ten orders with the highest failure rate (I/A) among those with at least one failed
/// delivery, each delivery person with rescheduling requests
/// compared with the average of their center's fleet, and the Spearman correlation between the order
/// priority and the on-time rate of each center. The first analysis comes first so a consumer that
/// limits the report to ten rows keeps the worst orders.
/// </summary>
public class PriorityCorrelationReport : IReport
{
    private const string FailureAnalysis = "Top incumplimientos";
    private const string FleetAnalysis = "Comparación con flota";
    private const string CorrelationAnalysis = "Correlación de prioridad";

    private readonly IApplicationDbContext _context;
    private readonly IUser _user;
    private readonly IIdentityService _identityService;

    /// <summary>Creates the report.</summary>
    /// <param name="context">Database context.</param>
    /// <param name="user">User of the request, which limits the visible routes.</param>
    /// <param name="identityService">Resolves the names of coordinators and delivery persons.</param>
    public PriorityCorrelationReport(
        IApplicationDbContext context,
        IUser user,
        IIdentityService identityService)
    {
        _context = context;
        _user = user;
        _identityService = identityService;
    }

    /// <inheritdoc />
    public string Id => "priority-correlation";

    /// <inheritdoc />
    public string Title => "Prioridad y rendimiento";

    /// <inheritdoc />
    public string Description =>
        "Correlación de Spearman y τb de Kendall entre prioridad y entregas a tiempo por centro, los diez pedidos con mayor tasa de incumplimiento y cada repartidor con reprogramaciones frente al promedio de su flota. La correlación no implica causalidad.";

    /// <inheritdoc />
    public IReadOnlyList<string> Columns { get; } =
    [
        "Centro",
        "Análisis",
        "Repartidor",
        "Prioridad",
        "Pedido",
        "Coordinador",
        "Intentos (A)",
        "Incumplimientos (I)",
        "Tasa I/A (%)",
        "Tasa a tiempo (%)",
        "Promedio de la flota (%)",
        "Coeficiente de Spearman",
        "Kendall τb",
        "Nota"
    ];

    /// <inheritdoc />
    public async Task<IReadOnlyList<object[]>> GetRowsAsync(ReportFilter filter, CancellationToken cancellationToken)
    {
        var routes = await _context.FinalRoutesFor(_user, filter)
            .Include(r => r.DistributionCenter)
            .Include(r => r.RouteOrders).ThenInclude(routeOrder => routeOrder.Order)
                .ThenInclude(order => order.DistributionCenter)
            .Include(r => r.RouteOrders).ThenInclude(routeOrder => routeOrder.DeliveryRecord)
            .Include(r => r.RouteOrders).ThenInclude(routeOrder => routeOrder.Rescheduling)
            .ToListAsync(cancellationToken);

        var assignments = routes
            .SelectMany(
                route => route.RouteOrders,
                (route, routeOrder) => new
                {
                    Center = route.DistributionCenter.Name,
                    route.DeliveryPersonId,
                    routeOrder.OrderId,
                    routeOrder.Order.Priority,
                    routeOrder.Order.EntryCoordinatorId,
                    OrderCenter = routeOrder.Order.DistributionCenter.Name,
                    Failed = routeOrder.DeliveryRecord?.Result == DeliveryResult.Failed,
                    OnTime = DeliveryRules.IsOnTime(routeOrder.DeliveryRecord, routeOrder.Order.DeadlineAt),
                    HasRescheduling = routeOrder.Rescheduling is not null
                })
            .ToList();

        var coordinatorNames = await _identityService.GetFullNamesAsync(
            assignments.Select(assignment => assignment.EntryCoordinatorId).Distinct().ToList(),
            cancellationToken);

        var rows = new List<object[]>();

        // (b) The ten orders with the highest failure rate, breaking ties by more failures. Only orders
        // with at least one failed delivery enter the list: an order that was never delivered has no
        // failure rate to rank and would fill the table with 0 % rows.
        var problematicOrders = assignments
            .GroupBy(assignment => assignment.OrderId)
            .Where(group => group.Any(assignment => assignment.Failed))
            .Select(group => new
            {
                OrderId = group.Key,
                Attempts = group.Count(),
                Failures = group.Count(assignment => assignment.Failed),
                Priority = group.First().Priority,
                CoordinatorId = group.First().EntryCoordinatorId,
                Center = group.First().OrderCenter
            })
            .Select(order => new
            {
                order.OrderId,
                order.Attempts,
                order.Failures,
                order.Priority,
                order.CoordinatorId,
                order.Center,
                Rate = Math.Round(100m * order.Failures / order.Attempts, 1)
            })
            .OrderByDescending(order => order.Rate)
            .ThenByDescending(order => order.Failures)
            .ThenBy(order => order.OrderId)
            .Take(10);

        rows.AddRange(problematicOrders.Select(order => (object[])
        [
            order.Center,
            FailureAnalysis,
            "",
            ReportText.Of(order.Priority),
            order.OrderId,
            coordinatorNames.GetValueOrDefault(order.CoordinatorId, order.CoordinatorId),
            order.Attempts,
            order.Failures,
            order.Rate,
            "",
            "",
            "",
            "",
            ""
        ]));

        // Only the routes with an assigned delivery person feed the fleet and the correlation.
        var assigned = assignments
            .Where(assignment => assignment.DeliveryPersonId is not null)
            .ToList();

        var personNames = await _identityService.GetFullNamesAsync(
            assigned.Select(assignment => assignment.DeliveryPersonId!).Distinct().ToList(),
            cancellationToken);

        var centers = assigned.GroupBy(assignment => assignment.Center).OrderBy(group => group.Key).ToList();

        // (c) Each delivery person with rescheduling requests against the average of their fleet.
        foreach (var center in centers)
        {
            var centerAssignments = center.ToList();
            var fleetRate = Math.Round(
                100m * centerAssignments.Count(assignment => assignment.OnTime) / centerAssignments.Count,
                1);

            var people = centerAssignments
                .GroupBy(assignment => assignment.DeliveryPersonId!)
                .Where(person => person.Any(assignment => assignment.HasRescheduling))
                .OrderBy(person => personNames.GetValueOrDefault(person.Key, person.Key));

            rows.AddRange(people.Select(person => (object[])
            [
                center.Key,
                FleetAnalysis,
                personNames.GetValueOrDefault(person.Key, person.Key),
                "",
                "",
                "",
                person.Count(),
                person.Count(assignment => assignment.Failed),
                "",
                Math.Round(100m * person.Count(assignment => assignment.OnTime) / person.Count(), 1),
                fleetRate,
                "",
                "",
                ""
            ]));
        }

        // (a) Spearman correlation between the priority and the on-time rate of each center.
        foreach (var center in centers)
        {
            var points = center
                .GroupBy(assignment => new { assignment.DeliveryPersonId, assignment.Priority })
                .Select(pair => (
                    X: (decimal)PriorityCode(pair.Key.Priority),
                    Y: Math.Round(100m * pair.Count(assignment => assignment.OnTime) / pair.Count(), 1)))
                .ToList();

            var coefficient = SpearmanCorrelation.Calculate(points);
            var tau = KendallCorrelation.Calculate(points);

            rows.Add([
                center.Key,
                CorrelationAnalysis,
                "",
                "",
                "",
                "",
                "",
                "",
                "",
                "",
                "",
                coefficient.HasValue ? coefficient.Value : "",
                tau.HasValue ? tau.Value : "",
                SampleNote(points.Count, coefficient)
            ]);
        }

        return rows;
    }

    /// <summary>
    /// Explains why a coefficient is missing or how much the sample can be trusted: with fewer than
    /// five pairs the coefficient has no practical validity, and below thirty it is unstable.
    /// Correlation never proves causation, so the report always says it.
    /// </summary>
    private static string SampleNote(int count, decimal? coefficient)
    {
        const string causality = "La correlación no implica causalidad";

        if (coefficient is null)
        {
            return count < 2
                ? "Sin datos suficientes para correlacionar"
                : "Sin correlación (sin varianza)";
        }

        return count switch
        {
            < 5 => $"Muestra insuficiente (n<5): sin validez práctica; {causality}",
            < 30 => $"Muestra pequeña (n<30): estimación inestable; {causality}",
            _ => causality
        };
    }

    /// <summary>Baja = 1, Media = 2, Urgente = 3, so the priority can be correlated as a number.</summary>
    private static int PriorityCode(OrderPriority priority) => priority switch
    {
        OrderPriority.Low => 1,
        OrderPriority.Medium => 2,
        OrderPriority.Urgent => 3,
        _ => 0
    };
}
