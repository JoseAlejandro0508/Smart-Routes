using NUnit.Framework;
using Shouldly;
using Smart_Routes.Application.Deliveries.Queries.GetAssignedRoutes;
using Smart_Routes.Application.Deliveries.Queries.GetDeliveryReportsByCenter;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Infrastructure.Data;
using static Smart_Routes.Application.UnitTests.Deliveries.DeliveryTestData;

namespace Smart_Routes.Application.UnitTests.Deliveries;

public class DeliveryQueriesTests
{
    private ApplicationDbContext _context = null!;

    [SetUp]
    public void SetUp() => _context = CreateContext();

    [TearDown]
    public void TearDown() => _context.Dispose();

    [Test]
    public async Task DeliveryPersonSeesOnlyTheirRoutesInVisitOrder()
    {
        var routes = await AssignedRoutes();

        var route = routes.ShouldHaveSingleItem();
        route.RouteId.ShouldBe(MarcoRoute);
        route.Stops.Select(s => s.OrderId).ShouldBe([SecondOrder, FirstOrder]);
        route.Stops.ShouldAllBe(s => s.Result == "Pending" && s.OnTime == null);
    }

    [Test]
    public async Task RoutesThatAreNoLongerApprovedAreNotListed()
    {
        AddReview(_context, MarcoRoute, ReviewDecision.Rejected, Now);

        (await AssignedRoutes()).ShouldBeEmpty();
    }

    [Test]
    public async Task ReportCountsOnTimeLateAndFailedDeliveries()
    {
        _context.DeliveryRecords.AddRange(
            new DeliveryRecord { RouteId = MarcoRoute, OrderId = FirstOrder, Result = DeliveryResult.Successful, DeliveredAt = Now },
            new DeliveryRecord { RouteId = MarcoRoute, OrderId = SecondOrder, Result = DeliveryResult.Successful, DeliveredAt = Now.AddHours(3) },
            new DeliveryRecord { RouteId = LuisRoute, OrderId = LuisOrder, Result = DeliveryResult.Failed, DeliveredAt = Now });
        await _context.SaveChangesAsync();

        var reports = await Reports("sofia", Roles.OperationsSupervisor);

        reports.ShouldBe([
            new DeliveryCenterReportDto(1, "Centro A", 1, 2, 2, 1, 0, 0),
            new DeliveryCenterReportDto(2, "Centro B", 1, 1, 0, 0, 1, 0)
        ]);
    }

    [TestCase(Ana, Roles.LogisticsCoordinator, new[] { 1 })]
    [TestCase(Luis, Roles.DeliveryPerson, new[] { 2 })]
    [TestCase("carlos", Roles.Administrator, new[] { 1, 2 })]
    public async Task ReportIsLimitedByTheRole(string userId, string role, int[] centerIds)
    {
        var reports = await Reports(userId, role);

        reports.Select(r => r.DistributionCenterId).ShouldBe(centerIds);
    }

    private Task<IReadOnlyList<AssignedRouteDto>> AssignedRoutes() =>
        new GetAssignedRoutesQueryHandler(_context, UserWith(Marco, Roles.DeliveryPerson))
            .Handle(new GetAssignedRoutesQuery(), CancellationToken.None);

    private Task<IReadOnlyList<DeliveryCenterReportDto>> Reports(string userId, string role) =>
        new GetDeliveryReportsByCenterQueryHandler(_context, UserWith(userId, role))
            .Handle(new GetDeliveryReportsByCenterQuery(), CancellationToken.None);
}
