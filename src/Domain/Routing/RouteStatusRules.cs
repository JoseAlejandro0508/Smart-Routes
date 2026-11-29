using System.Linq.Expressions;

using RouteStatus = Smart_Routes.Domain.Enums.RouteStatus;

namespace Smart_Routes.Domain.Routing;

/// <summary>
/// Derives the status of a route from its reviews (RF-12). The status is never stored:
/// the latest review by <see cref="BaseAuditableEntity.Created"/> decides it.
/// </summary>
public static class RouteStatusRules
{
    /// <summary>Status of a route given its reviews, computed in memory.</summary>
    public static RouteStatus From(IEnumerable<Review> reviews)
    {
        var latest = reviews.MaxBy(r => r.Created);
        if (latest is null)
        {
            return RouteStatus.PendingApproval;
        }

        return latest.Decision switch
        {
            ReviewDecision.Approved => RouteStatus.Approved,
            // A rejection that names a new criterion asks for the route to be rebuilt.
            ReviewDecision.Rejected when latest.BalanceCriterioId is not null => RouteStatus.InModification,
            ReviewDecision.Rejected => RouteStatus.Rejected,
            _ => RouteStatus.PendingApproval
        };
    }

    /// <summary>
    /// Same rule as <see cref="From"/>, written as an expression EF Core can translate to SQL,
    /// so listings and reports can filter by status in the database.
    /// </summary>
    public static Expression<Func<Route, bool>> HasStatus(RouteStatus status) => status switch
    {
        RouteStatus.PendingApproval => r =>
            !r.Reviews.Any() ||
            r.Reviews.OrderByDescending(v => v.Created).First().Decision == ReviewDecision.Pending,
        RouteStatus.Approved => r =>
            r.Reviews.Any() &&
            r.Reviews.OrderByDescending(v => v.Created).First().Decision == ReviewDecision.Approved,
        RouteStatus.InModification => r =>
            r.Reviews.Any() &&
            r.Reviews.OrderByDescending(v => v.Created).First().Decision == ReviewDecision.Rejected &&
            r.Reviews.OrderByDescending(v => v.Created).First().BalanceCriterioId != null,
        RouteStatus.Rejected => r =>
            r.Reviews.Any() &&
            r.Reviews.OrderByDescending(v => v.Created).First().Decision == ReviewDecision.Rejected &&
            r.Reviews.OrderByDescending(v => v.Created).First().BalanceCriterioId == null,
        _ => r => false
    };
}
