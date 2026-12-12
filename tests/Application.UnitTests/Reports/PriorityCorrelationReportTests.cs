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
/// RI-06: priority and delivery performance. The shared data has Marco's approved route with two
/// orders in center A and Luis's approved route with one order in center B. The rows of the report
/// are stacked: the ten orders with the highest failure rate, the delivery persons with rescheduling
/// requests against their fleet, and the Spearman correlation of each center.
/// </summary>
public class PriorityCorrelationReportTests
{
    private const string Sofia = "sofia";
    private const int SecondRoute = 3;

    private ApplicationDbContext _context = null!;

    [SetUp]
    public void SetUp() => _context = CreateContext();

    [TearDown]
    public void TearDown() => _context.Dispose();

    [Test]
    public async Task SpearmanMatchesAHandCalculatedCaseWithTies()
    {
        // (Marco, Baja) has two orders, none on time: 0 %. (Luis, Baja) has two orders, one on time:
        // 50 %. (Marco, Media) has two orders, one on time: 50 %. (Marco, Urgente) has one order,
        // delivered on time: 100 %. With those pairs Spearman is 0.83 and Kendall τb is 0.8 (see
        // their tests), and four pairs are not enough to trust the result.
        _context.Orders.Find(SecondOrder)!.Priority = OrderPriority.Medium;
        _context.Routes.Find(LuisRoute)!.DistributionCenterId = 1;
        _context.Orders.Find(LuisOrder)!.DistributionCenterId = 1;
        _context.SaveChanges();
        _context.ChangeTracker.Clear();

        AddOrder(4, 1, OrderPriority.Low);
        AddOrder(5, 1, OrderPriority.Medium);
        AddOrder(6, 1, OrderPriority.Low);
        AddOrder(7, 1, OrderPriority.Urgent);
        AddOrderToRoute(MarcoRoute, 4);
        AddOrderToRoute(MarcoRoute, 5);
        AddOrderToRoute(LuisRoute, 6);
        AddRoute(SecondRoute, 1, Marco, 7);

        AddDeliveryRecord(MarcoRoute, SecondOrder, DeliveryResult.Successful);
        AddDeliveryRecord(MarcoRoute, 5, DeliveryResult.Failed);
        AddDeliveryRecord(LuisRoute, LuisOrder, DeliveryResult.Successful);
        AddDeliveryRecord(SecondRoute, 7, DeliveryResult.Successful);

        var rows = await Rows(new ReportFilter());

        var correlation = rows.Single(r => r[1].Equals("Correlación de prioridad"));
        correlation[0].ShouldBe("Centro A");
        correlation[11].ShouldBe(0.83m);
        correlation[12].ShouldBe(0.8m);
        correlation[13].ShouldBe("Muestra insuficiente (n<5): sin validez práctica; La correlación no implica causalidad");
    }

    [Test]
    public async Task WithoutEnoughPairsTheReportSaysThereIsNoCorrelation()
    {
        var rows = await Rows(new ReportFilter());

        var correlations = rows.Where(r => r[1].Equals("Correlación de prioridad")).ToList();
        correlations.Count.ShouldBe(2);
        correlations.ShouldAllBe(r => r[11].Equals(""));
        correlations.ShouldAllBe(r => r[12].Equals(""));
        correlations.ShouldAllBe(r => r[13].Equals("Sin datos suficientes para correlacionar"));
    }

    [Test]
    public async Task APriorityWithNoVariationReturnsNoCorrelation()
    {
        _context.Routes.Find(LuisRoute)!.DistributionCenterId = 1;
        _context.Orders.Find(LuisOrder)!.DistributionCenterId = 1;
        _context.SaveChanges();
        _context.ChangeTracker.Clear();
        AddDeliveryRecord(LuisRoute, LuisOrder, DeliveryResult.Successful);

        var rows = await Rows(new ReportFilter(DistributionCenterId: 1));

        var correlation = rows.Single(r => r[1].Equals("Correlación de prioridad"));
        correlation[11].ShouldBe("");
        correlation[12].ShouldBe("");
        correlation[13].ShouldBe("Sin correlación (sin varianza)");
    }

    [Test]
    public async Task OrdersWithoutAnyFailedDeliveryAreNotListedAsProblematic()
    {
        // The seed has three assigned orders and not a single failure: a list of "top failures"
        // must stay empty instead of being filled with 0 % rows.
        var rows = await Rows(new ReportFilter());

        TopRows(rows).ShouldBeEmpty();
    }

    [Test]
    public async Task ProblematicOrdersAreOrderedByFailureRate()
    {
        // Order 1 was assigned twice and failed once (50 %); the other orders were never delivered.
        AddDeliveryRecord(MarcoRoute, FirstOrder, DeliveryResult.Failed);
        AddRoute(SecondRoute, 1, Marco, FirstOrder);
        AddDeliveryRecord(SecondRoute, FirstOrder, DeliveryResult.Successful);

        var rows = await Rows(new ReportFilter());

        var problematic = TopRows(rows);
        problematic[0].ShouldBe(
            ["Centro A", "Top incumplimientos", "", "Baja", FirstOrder, "Ana Demo", 2, 1, 50m, "", "", "", "", ""]);
    }

    [Test]
    public async Task OrdersWithTheSameRateAreOrderedByMoreFailuresFirst()
    {
        // Order 1 fails in two routes (I = 2) and order 2 fails in one (I = 1): both have a 100 % rate.
        AddDeliveryRecord(MarcoRoute, FirstOrder, DeliveryResult.Failed);
        AddDeliveryRecord(MarcoRoute, SecondOrder, DeliveryResult.Failed);
        AddRoute(SecondRoute, 1, Marco, FirstOrder);
        AddDeliveryRecord(SecondRoute, FirstOrder, DeliveryResult.Failed);

        var rows = await Rows(new ReportFilter());

        var problematic = TopRows(rows);
        problematic[0][4].ShouldBe(FirstOrder);
        problematic[0][7].ShouldBe(2);
        problematic[1][4].ShouldBe(SecondOrder);
        problematic[1][7].ShouldBe(1);
    }

    [Test]
    public async Task OnlyTheTenWorstOrdersAreListed()
    {
        AddDeliveryRecord(MarcoRoute, FirstOrder, DeliveryResult.Failed);
        AddDeliveryRecord(MarcoRoute, SecondOrder, DeliveryResult.Failed);

        for (var id = 4; id <= 12; id++)
        {
            AddOrder(id, 1, OrderPriority.Low);
            AddOrderToRoute(MarcoRoute, id);
            AddDeliveryRecord(MarcoRoute, id, DeliveryResult.Failed);
        }

        var rows = await Rows(new ReportFilter());

        TopRows(rows).Count.ShouldBe(10);
    }

    [Test]
    public async Task OnlyDeliveryPersonsWithReschedulingsAreComparedWithTheirFleet()
    {
        AddDeliveryRecord(MarcoRoute, FirstOrder, DeliveryResult.Successful);
        _context.Routes.Find(LuisRoute)!.DistributionCenterId = 1;
        _context.Orders.Find(LuisOrder)!.DistributionCenterId = 1;
        _context.SaveChanges();
        _context.ChangeTracker.Clear();
        AddDeliveryRecord(LuisRoute, LuisOrder, DeliveryResult.Successful);
        AddRescheduling(_context, ReschedulingStatus.Pending, Now);

        var rows = await Rows(new ReportFilter(DistributionCenterId: 1));

        var fleet = rows.Where(r => r[1].Equals("Comparación con flota")).ToList();
        // Marco delivered 1 of 2 orders; the fleet of the center delivered 2 of 3.
        fleet.ShouldHaveSingleItem().ShouldBe(
            ["Centro A", "Comparación con flota", "Marco Demo", "", "", "", 2, 0, "", 50m, 66.7m, "", "", ""]);
    }

    [Test]
    public async Task CoordinatorOnlySeesTheCentersWhereTheyAreAuthorized()
    {
        var rows = await Rows(new ReportFilter(), Ana, Roles.LogisticsCoordinator);

        rows.Select(r => (string)r[0]).Distinct().ShouldBe(["Centro A"]);
    }

    private static IReadOnlyList<object[]> TopRows(IReadOnlyList<object[]> rows) =>
        rows.Where(r => r[1].Equals("Top incumplimientos")).ToList();

    private Task<IReadOnlyList<object[]>> Rows(
        ReportFilter filter,
        string userId = Sofia,
        string role = Roles.OperationsSupervisor) =>
        new PriorityCorrelationReport(_context, UserWith(userId, role), Names())
            .GetRowsAsync(filter, CancellationToken.None);

    private void AddOrder(int id, int centerId, OrderPriority priority)
    {
        _context.Orders.Add(new Order
        {
            Id = id,
            Description = $"Pedido {id}",
            Priority = priority,
            WeightKg = 1,
            EntryDate = new DateOnly(2026, 12, 1),
            DeadlineAt = Now.AddHours(2),
            Status = OrderStatus.InRoute,
            EntryCoordinatorId = Ana,
            DistributionCenterId = centerId,
            StopId = 1
        });
        _context.SaveChanges();
        _context.ChangeTracker.Clear();
    }

    private void AddOrderToRoute(int routeId, int orderId)
    {
        _context.Routes.Find(routeId)!.RouteOrders.Add(new RouteOrder { OrderId = orderId });
        _context.SaveChanges();
        _context.ChangeTracker.Clear();
    }

    /// <summary>Adds another approved route of the delivery person that carries the given orders.</summary>
    private void AddRoute(int id, int centerId, string deliveryPersonId, params int[] orderIds)
    {
        var route = new Route
        {
            Id = id,
            ScheduledDate = new DateTimeOffset(2026, 12, 3, 0, 0, 0, TimeSpan.Zero),
            GeneratorCoordinatorId = Ana,
            DistributionCenterId = centerId,
            DeliveryPersonId = deliveryPersonId,
            BalanceCriterionId = 1
        };
        foreach (var orderId in orderIds)
        {
            route.RouteOrders.Add(new RouteOrder { OrderId = orderId });
        }

        route.Reviews.Add(new Review
        {
            Decision = ReviewDecision.Approved,
            SupervisorId = Sofia,
            Created = Now.AddHours(-4)
        });
        _context.Routes.Add(route);
        _context.SaveChanges();
        _context.ChangeTracker.Clear();
    }

    private void AddDeliveryRecord(int routeId, int orderId, DeliveryResult result)
    {
        _context.DeliveryRecords.Add(new DeliveryRecord
        {
            RouteId = routeId,
            OrderId = orderId,
            Result = result,
            DeliveredAt = Now.AddHours(-1)
        });
        _context.SaveChanges();
        _context.ChangeTracker.Clear();
    }

    private static IIdentityService Names()
    {
        var identity = new Mock<IIdentityService>();
        identity.Setup(i => i.GetFullNamesAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Dictionary<string, string>
            {
                [Ana] = "Ana Demo",
                [Sofia] = "Sofía Demo",
                [Marco] = "Marco Demo",
                [Luis] = "Luis Demo"
            });
        return identity.Object;
    }
}
