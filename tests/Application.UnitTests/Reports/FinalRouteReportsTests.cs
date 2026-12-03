using Moq;
using NUnit.Framework;
using Shouldly;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Reports;
using Smart_Routes.Application.Reports.Definitions;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Infrastructure.Data;
using static Smart_Routes.Application.UnitTests.Deliveries.DeliveryTestData;

namespace Smart_Routes.Application.UnitTests.Reports;

/// <summary>
/// The test data has Marco's route with two orders in center A and Luis's route with one in center B,
/// both approved. Here the second order of Marco is urgent and the others are low.
/// </summary>
public class FinalRouteReportsTests
{
    private const string Sofia = "sofia";
    private const int SecondRoute = 3;

    private ApplicationDbContext _context = null!;

    [SetUp]
    public void SetUp()
    {
        _context = CreateContext();
        _context.Orders.Find(SecondOrder)!.Priority = OrderPriority.Urgent;
        _context.SaveChanges();
        _context.ChangeTracker.Clear();
    }

    [TearDown]
    public void TearDown() => _context.Dispose();

    [Test]
    public async Task OrderInTwoFinalRoutesHasASingleRowThatCountsBoth()
    {
        AddSecondRoute(ReviewDecision.Approved);

        var rows = await ManagedOrders(new ReportFilter(DistributionCenterId: 1));

        rows.Count.ShouldBe(2);
        rows[0].ShouldBe(["Centro A", "Centro", "Urgente", SecondOrder, "Pedido 2", 1]);
        rows[1].ShouldBe(["Centro A", "Centro", "Baja", FirstOrder, "Pedido 1", 2]);
    }

    [Test]
    public async Task MostManagedOrdersGoFirstWithinTheSameZoneAndPriority()
    {
        _context.Orders.Find(SecondOrder)!.Priority = OrderPriority.Low;
        _context.SaveChanges();
        AddSecondRoute(ReviewDecision.Approved, SecondOrder);

        var rows = await ManagedOrders(new ReportFilter(DistributionCenterId: 1));

        rows.Select(r => (r[3], r[5])).ShouldBe([(SecondOrder, 2), (FirstOrder, 1)]);
    }

    [Test]
    public async Task RoutesWhoseLatestReviewIsNotAnApprovalDoNotCount()
    {
        AddSecondRoute(ReviewDecision.Rejected);
        AddReview(_context, LuisRoute, ReviewDecision.Rejected, Now);

        var orders = await ManagedOrders(new ReportFilter());
        var performance = await Performance(new ReportFilter());

        orders.Select(r => (r[3], r[5])).ShouldBe([(SecondOrder, 1), (FirstOrder, 1)]);
        performance.ShouldAllBe(r => r[0].Equals("Marco Demo"));
        performance.Sum(r => (int)r[3]).ShouldBe(2);
    }

    [Test]
    public async Task OrderWithoutADeliveryRecordIsAssignedButNotOnTime()
    {
        AddDelivery(_context, DeliveryResult.Successful);

        var rows = await Performance(new ReportFilter(DistributionCenterId: 1));

        rows.Count.ShouldBe(2);
        rows[0].ShouldBe(["Marco Demo", "Centro A", "Urgente", 1, 0, 0m]);
        rows[1].ShouldBe(["Marco Demo", "Centro A", "Baja", 1, 1, 100m]);
    }

    [Test]
    public async Task EachRouteKeepsItsOwnAttemptOfTheSameOrder()
    {
        AddDelivery(_context, DeliveryResult.Failed);
        AddSecondRoute(ReviewDecision.Approved);
        _context.DeliveryRecords.Add(new DeliveryRecord
        {
            RouteId = SecondRoute, OrderId = FirstOrder, Result = DeliveryResult.Successful, DeliveredAt = Now
        });
        _context.SaveChanges();

        var all = await Performance(new ReportFilter(DistributionCenterId: 1));
        var second = await Performance(new ReportFilter(RouteId: SecondRoute));

        all.Single(r => r[2].Equals("Baja")).ShouldBe(["Marco Demo", "Centro A", "Baja", 2, 1, 50m]);
        second.ShouldHaveSingleItem().ShouldBe(["Marco Demo", "Centro A", "Baja", 1, 1, 100m]);
    }

    [Test]
    public async Task DeliveryAfterTheDeadlineIsNotOnTime()
    {
        _context.Orders.Find(FirstOrder)!.DeadlineAt = Now.AddHours(-3);
        _context.SaveChanges();
        AddDelivery(_context, DeliveryResult.Successful);

        var rows = await Performance(new ReportFilter(DistributionCenterId: 1));

        rows.Single(r => r[2].Equals("Baja"))[4].ShouldBe(0);
    }

    [Test]
    public async Task DeliveryPersonOfTwoCentersHasOneRowPerPriority()
    {
        _context.Routes.Find(LuisRoute)!.DeliveryPersonId = Marco;
        _context.SaveChanges();

        var rows = await Performance(new ReportFilter());

        rows.Single(r => r[2].Equals("Baja")).ShouldBe(["Marco Demo", "Centro A, Centro B", "Baja", 2, 0, 0m]);
    }

    [Test]
    public async Task DatesUseTheScheduledDayOfTheRoute()
    {
        AddSecondRoute(ReviewDecision.Approved);
        var firstDay = new ReportFilter(1, From: new DateOnly(2026, 12, 2), To: new DateOnly(2026, 12, 2));
        var secondDay = new ReportFilter(1, From: new DateOnly(2026, 12, 3));

        (await ManagedOrders(firstDay)).Select(r => r[5]).ShouldBe([1, 1]);
        (await Performance(firstDay)).Sum(r => (int)r[3]).ShouldBe(2);
        (await ManagedOrders(secondDay)).ShouldHaveSingleItem()[3].ShouldBe(FirstOrder);
        (await Performance(secondDay)).Sum(r => (int)r[3]).ShouldBe(1);
    }

    [Test]
    public async Task CoordinatorOnlySeesTheCentersWhereTheyAreAuthorized()
    {
        var orders = await ManagedOrders(new ReportFilter(), Ana, Roles.LogisticsCoordinator);
        var performance = await Performance(new ReportFilter(), Ana, Roles.LogisticsCoordinator);

        orders.Count.ShouldBe(2);
        orders.ShouldAllBe(r => r[0].Equals("Centro A"));
        performance.Count.ShouldBe(2);
        performance.ShouldAllBe(r => r[1].Equals("Centro A"));
    }

    /// <summary>Adds another route of Marco for the next day that carries an order again.</summary>
    private void AddSecondRoute(ReviewDecision decision, int orderId = FirstOrder)
    {
        var route = new Route
        {
            Id = SecondRoute,
            ScheduledDate = new DateTimeOffset(2026, 12, 3, 0, 0, 0, TimeSpan.Zero),
            GeneratorCoordinatorId = Ana,
            DistributionCenterId = 1,
            DeliveryPersonId = Marco,
            BalanceCriterionId = 1
        };
        route.RouteOrders.Add(new RouteOrder { OrderId = orderId });
        _context.Routes.Add(route);
        _context.SaveChanges();
        AddReview(_context, SecondRoute, decision, Now);
    }

    private Task<IReadOnlyList<object[]>> ManagedOrders(ReportFilter filter, string userId = Sofia, string role = Roles.OperationsSupervisor) =>
        new ManagedOrdersReport(_context, UserWith(userId, role)).GetRowsAsync(filter, CancellationToken.None);

    private Task<IReadOnlyList<object[]>> Performance(ReportFilter filter, string userId = Sofia, string role = Roles.OperationsSupervisor)
    {
        var identity = new Mock<IIdentityService>();
        identity.Setup(i => i.GetFullNamesAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Dictionary<string, string> { [Marco] = "Marco Demo", [Luis] = "Luis Demo" });

        return new DeliveryPerformanceReport(_context, UserWith(userId, role), identity.Object).GetRowsAsync(filter, CancellationToken.None);
    }
}
