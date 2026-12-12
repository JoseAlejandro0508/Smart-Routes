using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Routes;
using Smart_Routes.Domain.Routing;
using Smart_Routes.Domain.Services;

namespace Smart_Routes.Application.Reports.Definitions;

/// <summary>
/// RI-05: comparison between distribution centers. There is one row per center, zone and priority of
/// the orders carried by its generated routes. Every row of a center repeats the number of routes
/// generated in it and how many of the parameters of their balance criteria the routes satisfy, so
/// the centers can be compared with each other.
/// </summary>
public class CenterComparisonReport : IReport
{
    private readonly IApplicationDbContext _context;
    private readonly IUser _user;
    private readonly RouteBalanceParameterEvaluator _evaluator;

    /// <summary>Creates the report.</summary>
    /// <param name="context">Database context.</param>
    /// <param name="user">User of the request, which limits the visible routes.</param>
    /// <param name="evaluator">Evaluator of the balance parameters of each route.</param>
    public CenterComparisonReport(
        IApplicationDbContext context,
        IUser user,
        RouteBalanceParameterEvaluator evaluator)
    {
        _context = context;
        _user = user;
        _evaluator = evaluator;
    }

    /// <inheritdoc />
    public string Id => "center-comparison";

    /// <inheritdoc />
    public string Title => "Comparación entre centros";

    /// <inheritdoc />
    public string Description =>
        "Rutas generadas por centro y distribución de sus pedidos por zona y prioridad, con el cumplimiento de los parámetros de equilibrio.";

    /// <inheritdoc />
    public IReadOnlyList<string> Columns { get; } =
    [
        "Centro",
        "Zona",
        "Prioridad",
        "Pedidos",
        "% de pedidos del centro",
        "Rutas generadas",
        "Parámetros cumplidos",
        "Parámetros evaluados",
        "% de cumplimiento"
    ];

    /// <inheritdoc />
    public async Task<IReadOnlyList<object[]>> GetRowsAsync(ReportFilter filter, CancellationToken cancellationToken)
    {
        // Generated routes, in any status, with the same filters as RI-01.
        var query = _context.Routes.AsNoTracking().VisibleTo(_user, _context);

        if (filter.DistributionCenterId is not null)
        {
            query = query.Where(r => r.DistributionCenterId == filter.DistributionCenterId);
        }

        if (filter.FromInstant is { } from)
        {
            query = query.Where(r => r.Created >= from);
        }

        if (filter.ToInstant is { } to)
        {
            query = query.Where(r => r.Created < to);
        }

        var routes = await query
            .Include(r => r.DistributionCenter)
            .Include(r => r.BalanceCriterion).ThenInclude(criterion => criterion.Parameters)
            .Include(r => r.RouteOrders).ThenInclude(routeOrder => routeOrder.Order)
                .ThenInclude(order => order.Stop).ThenInclude(stop => stop.Zone)
            .ToListAsync(cancellationToken);

        var rows = new List<object[]>();

        foreach (var center in routes.GroupBy(r => r.DistributionCenter.Name).OrderBy(group => group.Key))
        {
            var centerRoutes = center.ToList();

            var (satisfied, evaluated) = EvaluateParameters(centerRoutes);
            var compliance = evaluated == 0
                ? (object)string.Empty
                : Math.Round(100m * satisfied / evaluated, 1);

            // An order can appear in several routes, but it is a single order of the center.
            var orders = centerRoutes
                .SelectMany(route => route.RouteOrders)
                .GroupBy(routeOrder => routeOrder.OrderId)
                .Select(group => group.First().Order)
                .ToList();

            var centerRows = orders
                .GroupBy(order => new { Zone = order.Stop.Zone.Name, order.Priority })
                .OrderBy(group => group.Key.Zone)
                .ThenByDescending(group => group.Key.Priority)
                .ToList();

            var percentages = PercentagesOf(centerRows.Select(group => group.Count()).ToList());

            rows.AddRange(centerRows.Select((group, index) => (object[])
            [
                center.Key,
                group.Key.Zone,
                ReportText.Of(group.Key.Priority),
                group.Count(),
                percentages[index],
                centerRoutes.Count,
                satisfied,
                evaluated,
                compliance
            ]));
        }

        return rows;
    }

    /// <summary>
    /// Shares out 100 % among the counts in tenths of a percent. Rounding every group on its own can
    /// add up to 99.9 % or 100.1 %, so the tenths left over go to the groups with the largest
    /// remainder; the report can be added up and it always gives 100 %.
    /// </summary>
    private static decimal[] PercentagesOf(IReadOnlyList<int> counts)
    {
        var total = counts.Sum();
        var exactTenths = counts.Select(count => 1000m * count / total).ToList();
        var tenths = exactTenths.Select(Math.Floor).ToList();

        var leftOver = 1000 - (int)tenths.Sum();

        var winners = exactTenths
            .Select((value, index) => (Remainder: value - tenths[index], Index: index))
            .OrderByDescending(item => item.Remainder)
            .ThenBy(item => item.Index)
            .Take(leftOver)
            .Select(item => item.Index);

        foreach (var index in winners)
        {
            tenths[index] += 1m;
        }

        return tenths.Select(value => value / 10m).ToArray();
    }

    /// <summary>
    /// Evaluates every parameter of the criterion of each route against the route's orders, using the
    /// same evaluator as the route generator.
    /// </summary>
    private (int Satisfied, int Evaluated) EvaluateParameters(IReadOnlyCollection<Domain.Entities.Route> routes)
    {
        var satisfied = 0;
        var evaluated = 0;

        foreach (var route in routes)
        {
            var snapshot = RouteOrderSelector.ToSnapshot(
                route.RouteOrders
                    .Select(routeOrder => new RouteCandidate(
                        routeOrder.OrderId,
                        routeOrder.Order.StopId,
                        routeOrder.Order.Stop.ZoneId,
                        routeOrder.Order.WeightKg,
                        routeOrder.Order.DeliveryType,
                        routeOrder.Order.Priority,
                        routeOrder.Order.DeadlineAt))
                    .ToList());

            foreach (var parameter in route.BalanceCriterion.Parameters)
            {
                evaluated++;
                if (_evaluator.Evaluate(parameter, parameter.AppliedValue, snapshot).IsSatisfied)
                {
                    satisfied++;
                }
            }
        }

        return (satisfied, evaluated);
    }
}
