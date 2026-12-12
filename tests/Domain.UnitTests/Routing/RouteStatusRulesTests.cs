using NUnit.Framework;
using Shouldly;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Domain.Routing;

using RouteStatus = Smart_Routes.Domain.Enums.RouteStatus;

namespace Smart_Routes.Domain.UnitTests.Routing;

public class RouteStatusRulesTests
{
    private static readonly DateTimeOffset Start = new(2026, 11, 1, 9, 0, 0, TimeSpan.Zero);

    [Test]
    public void RouteWithoutReviewsIsPendingApproval()
    {
        CheckStatus(RouteWith(), RouteStatus.PendingApproval);
    }

    [Test]
    public void LatestPendingReviewMeansPendingApproval()
    {
        CheckStatus(RouteWith(MakeReview(ReviewDecision.Pending, 0)), RouteStatus.PendingApproval);
    }

    [Test]
    public void ApprovedReviewMeansApproved()
    {
        CheckStatus(RouteWith(MakeReview(ReviewDecision.Approved, 0)), RouteStatus.Approved);
    }

    [Test]
    public void RejectionWithoutCriterionMeansRejected()
    {
        CheckStatus(RouteWith(MakeReview(ReviewDecision.Rejected, 0)), RouteStatus.Rejected);
    }

    [Test]
    public void RejectionWithCriterionMeansInModification()
    {
        CheckStatus(RouteWith(MakeReview(ReviewDecision.Rejected, 0, criterionId: 7)), RouteStatus.InModification);
    }

    [Test]
    public void LaterRejectionRevokesAnApproval()
    {
        var route = RouteWith(
            MakeReview(ReviewDecision.Approved, 0),
            MakeReview(ReviewDecision.Rejected, 1));

        CheckStatus(route, RouteStatus.Rejected);
    }

    [Test]
    public void TheDateDecidesNotThePositionInTheList()
    {
        var route = RouteWith(
            MakeReview(ReviewDecision.Rejected, 2),
            MakeReview(ReviewDecision.Approved, 1));

        CheckStatus(route, RouteStatus.Rejected);
    }

    // Checks the in-memory rule and the SQL filter together so they cannot drift apart.
    private static void CheckStatus(Route route, RouteStatus expected)
    {
        RouteStatusRules.From(route.Reviews).ShouldBe(expected);

        foreach (var status in Enum.GetValues<RouteStatus>())
        {
            var matches = RouteStatusRules.HasStatus(status).Compile()(route);
            matches.ShouldBe(status == expected, $"filter for {status}");
        }
    }

    private static Route RouteWith(params Review[] reviews)
    {
        var route = new Route();
        foreach (var review in reviews)
        {
            route.Reviews.Add(review);
        }

        return route;
    }

    private static Review MakeReview(ReviewDecision decision, int days, int? criterionId = null) => new()
    {
        Decision = decision,
        Created = Start.AddDays(days),
        BalanceCriterioId = criterionId
    };
}
