using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Routes;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Routing;
using RouteStatus = Smart_Routes.Domain.Enums.RouteStatus;

namespace Smart_Routes.Application.Reports;

/// <summary>Common query of the reports about final routes.</summary>
internal static class FinalRoutes
{
    /// <summary>
    /// Final routes (the latest review approved them) that the user can see, limited by the center,
    /// the route and the scheduled date of the filter.
    /// </summary>
    public static IQueryable<Route> FinalRoutesFor(this IApplicationDbContext context, IUser user, ReportFilter filter)
    {
        var query = context.Routes
            .AsNoTracking()
            .Where(RouteStatusRules.HasStatus(RouteStatus.Approved))
            .VisibleTo(user, context);

        if (filter.DistributionCenterId is not null)
        {
            query = query.Where(r => r.DistributionCenterId == filter.DistributionCenterId);
        }

        if (filter.RouteId is not null)
        {
            query = query.Where(r => r.Id == filter.RouteId);
        }

        if (filter.FromInstant is { } from)
        {
            query = query.Where(r => r.ScheduledDate >= from);
        }

        if (filter.ToInstant is { } to)
        {
            query = query.Where(r => r.ScheduledDate < to);
        }

        return query;
    }
}
