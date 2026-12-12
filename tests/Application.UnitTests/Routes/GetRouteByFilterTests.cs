using NUnit.Framework;
using Shouldly;
using Smart_Routes.Application.Routes.Queries.GetRouteByFilter;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Infrastructure.Data;
using static Smart_Routes.Application.UnitTests.Deliveries.DeliveryTestData;

namespace Smart_Routes.Application.UnitTests.Routes;

/// <summary>
/// ROUTE-03 must actually apply the supervisor filter (R-08): a route only matches when one of
/// its reviews was written by that supervisor. The sample data already has a "sofia" review on
/// both routes, so the tests add a different supervisor to tell them apart.
/// </summary>
public class GetRouteByFilterTests
{
    private ApplicationDbContext _context = null!;

    [SetUp]
    public void SetUp() => _context = CreateContext();

    [TearDown]
    public void TearDown() => _context.Dispose();

    [Test]
    public async Task SupervisorFilterKeepsOnlyRoutesReviewedByThatSupervisor()
    {
        AddReviewBy("raul", LuisRoute, ReviewDecision.Rejected);

        var handler = new GetRouteByFilterHandler(_context);

        var sofia = await handler.Handle(new GetRouteByFilter { SupervisorId = "sofia" }, default);
        var raul = await handler.Handle(new GetRouteByFilter { SupervisorId = "raul" }, default);
        var unknown = await handler.Handle(new GetRouteByFilter { SupervisorId = "nadie" }, default);

        sofia.Select(route => route.Id).OrderBy(id => id).ShouldBe([MarcoRoute, LuisRoute]);
        raul.Select(route => route.Id).ShouldBe([LuisRoute]);
        unknown.ShouldBeEmpty();
    }

    [Test]
    public async Task SupervisorFilterCombinesWithTheStateFilter()
    {
        // Leave Luis' route with a single review, by raul and rejected.
        _context.Reviews.RemoveRange(_context.Reviews.Where(review => review.RouteId == LuisRoute));
        _context.SaveChanges();
        _context.ChangeTracker.Clear();
        AddReviewBy("raul", LuisRoute, ReviewDecision.Rejected);

        var handler = new GetRouteByFilterHandler(_context);

        var rejectedByRaul = await handler.Handle(
            new GetRouteByFilter { SupervisorId = "raul", State = ReviewDecision.Rejected }, default);
        var approvedByRaul = await handler.Handle(
            new GetRouteByFilter { SupervisorId = "raul", State = ReviewDecision.Approved }, default);
        var approvedBySofia = await handler.Handle(
            new GetRouteByFilter { SupervisorId = "sofia", State = ReviewDecision.Approved }, default);

        rejectedByRaul.Select(route => route.Id).ShouldBe([LuisRoute]);
        approvedByRaul.ShouldBeEmpty();
        approvedBySofia.Select(route => route.Id).ShouldBe([MarcoRoute]);
    }

    private void AddReviewBy(string supervisorId, int routeId, ReviewDecision decision)
    {
        _context.Reviews.Add(new Review
        {
            RouteId = routeId,
            SupervisorId = supervisorId,
            Decision = decision,
            Created = Now
        });
        _context.SaveChanges();
        _context.ChangeTracker.Clear();
    }
}
