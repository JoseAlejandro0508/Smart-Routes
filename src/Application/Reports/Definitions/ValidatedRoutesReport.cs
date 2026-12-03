using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Routes;
using Smart_Routes.Domain.Enums;

namespace Smart_Routes.Application.Reports.Definitions;

/// <summary>
/// RI-03: reviews made by a supervisor in chronological order, with their date, decision and observations.
/// A route reviewed several times has one row per review.
/// </summary>
public class ValidatedRoutesReport : IReport
{
    private readonly IApplicationDbContext _context;
    private readonly IUser _user;
    private readonly IIdentityService _identityService;

    /// <summary>Creates the report.</summary>
    public ValidatedRoutesReport(IApplicationDbContext context, IUser user, IIdentityService identityService)
    {
        _context = context;
        _user = user;
        _identityService = identityService;
    }

    /// <inheritdoc />
    public string Id => "validated-routes";

    /// <inheritdoc />
    public string Title => "Rutas validadas por revisor";

    /// <inheritdoc />
    public string Description => "Historial de revisiones de los supervisores, con la fecha de validación, la decisión y las observaciones.";

    /// <inheritdoc />
    public IReadOnlyList<string> Columns { get; } =
        ["Supervisor", "Ruta", "Centro", "Fecha de validación (UTC)", "Decisión", "Observaciones"];

    /// <inheritdoc />
    public async Task<IReadOnlyList<object[]>> GetRowsAsync(ReportFilter filter, CancellationToken cancellationToken)
    {
        var visibleRoutes = _context.Routes.VisibleTo(_user, _context);

        // A pending review has no decision yet, so it does not validate anything.
        var query = _context.Reviews
            .AsNoTracking()
            .Where(v => v.Decision != ReviewDecision.Pending && visibleRoutes.Any(r => r.Id == v.RouteId));

        if (!string.IsNullOrWhiteSpace(filter.SupervisorId))
        {
            query = query.Where(v => v.SupervisorId == filter.SupervisorId);
        }

        if (filter.OnlyApproved)
        {
            query = query.Where(v => v.Decision == ReviewDecision.Approved);
        }

        if (filter.DistributionCenterId is not null)
        {
            query = query.Where(v => v.Route.DistributionCenterId == filter.DistributionCenterId);
        }

        if (filter.FromInstant is { } from)
        {
            query = query.Where(v => v.Created >= from);
        }

        if (filter.ToInstant is { } to)
        {
            query = query.Where(v => v.Created < to);
        }

        var reviews = await query
            .OrderBy(v => v.Created)
            .ThenBy(v => v.Id)
            .Select(v => new
            {
                v.SupervisorId,
                v.RouteId,
                CenterName = v.Route.DistributionCenter.Name,
                v.Created,
                v.Decision,
                v.Observations
            })
            .ToListAsync(cancellationToken);

        var names = await _identityService.GetFullNamesAsync(
            reviews.Select(v => v.SupervisorId).Distinct().ToList(), cancellationToken);

        return reviews
            .Select(v => (object[])
            [
                names.GetValueOrDefault(v.SupervisorId, v.SupervisorId),
                v.RouteId,
                v.CenterName,
                ReportText.Of(v.Created),
                ReportText.Of(v.Decision),
                v.Observations ?? ""
            ])
            .ToList();
    }
}
