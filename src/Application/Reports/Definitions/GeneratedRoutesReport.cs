using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Routes;
using Smart_Routes.Domain.Routing;

namespace Smart_Routes.Application.Reports.Definitions;

/// <summary>
/// RI-01: routes generated in a center, in any status, with their creator, creation date and the
/// parameters applied. There is one row per parameter of the criterion of each route.
/// </summary>
public class GeneratedRoutesReport : IReport
{
    private readonly IApplicationDbContext _context;
    private readonly IUser _user;
    private readonly IIdentityService _identityService;

    /// <summary>Creates the report.</summary>
    public GeneratedRoutesReport(IApplicationDbContext context, IUser user, IIdentityService identityService)
    {
        _context = context;
        _user = user;
        _identityService = identityService;
    }

    /// <inheritdoc />
    public string Id => "generated-routes";

    /// <inheritdoc />
    public string Title => "Rutas generadas por centro";

    /// <inheritdoc />
    public string Description => "Rutas generadas automáticamente, con su creador, la fecha de creación y los parámetros aplicados.";

    /// <inheritdoc />
    public IReadOnlyList<string> Columns { get; } =
    [
        "Ruta", "Centro", "Fecha de creación (UTC)", "Coordinador", "Estado", "Criterio", "Métrica", "Operador", "Valor aplicado"
    ];

    /// <inheritdoc />
    public async Task<IReadOnlyList<object[]>> GetRowsAsync(ReportFilter filter, CancellationToken cancellationToken)
    {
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
            .Include(r => r.Reviews)
            .Include(r => r.BalanceCriterion).ThenInclude(c => c.Parameters)
            .OrderByDescending(r => r.Created)
            .ThenByDescending(r => r.Id)
            .ToListAsync(cancellationToken);

        var names = await _identityService.GetFullNamesAsync(
            routes.Select(r => r.GeneratorCoordinatorId).Distinct().ToList(), cancellationToken);

        var rows = new List<object[]>();
        foreach (var route in routes)
        {
            object[] routeCells =
            [
                route.Id,
                route.DistributionCenter.Name,
                ReportText.Of(route.Created),
                names.GetValueOrDefault(route.GeneratorCoordinatorId, route.GeneratorCoordinatorId),
                ReportText.Of(RouteStatusRules.From(route.Reviews)),
                route.BalanceCriterion.Name
            ];

            // A route whose criterion has no parameters is still listed.
            if (route.BalanceCriterion.Parameters.Count == 0)
            {
                rows.Add([.. routeCells, "", "", ""]);
            }

            rows.AddRange(route.BalanceCriterion.Parameters
                .OrderBy(p => p.Id)
                .Select(p => (object[])
                [
                    .. routeCells,
                    ReportText.Of(p.Metric, p.TargetDeliveryType),
                    ReportText.Of(p.Operator),
                    p.AppliedValue
                ]));
        }

        return rows;
    }
}
