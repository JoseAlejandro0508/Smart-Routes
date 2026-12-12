using System.Globalization;
using NUnit.Framework;
using Shouldly;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Reports;
using Smart_Routes.Application.Reports.Definitions;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Domain.Services;
using Smart_Routes.Infrastructure.Data;
using static Smart_Routes.Application.UnitTests.Deliveries.DeliveryTestData;

namespace Smart_Routes.Application.UnitTests.Reports;

/// <summary>
/// RI-05: comparative analysis between centers. The shared data has Marco's route with two orders in
/// center A and Luis's route with one order in center B, both approved. Here the second order of
/// Marco is urgent, so center A has to show two priority groups.
/// </summary>
public class CenterComparisonReportTests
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
    public async Task OrdersAreGroupedByCenterZoneAndPriorityWithTheTotalsOfTheCenter()
    {
        var rows = await Rows(new ReportFilter());

        rows.Count.ShouldBe(3);
        rows[0].ShouldBe(["Centro A", "Centro", "Urgente", 1, 50m, 1, 0, 0, ""]);
        rows[1].ShouldBe(["Centro A", "Centro", "Baja", 1, 50m, 1, 0, 0, ""]);
        rows[2].ShouldBe(["Centro B", "Centro", "Baja", 1, 100m, 1, 0, 0, ""]);
    }

    [Test]
    public async Task ThePercentagesOfEachCenterAddUpToOneHundred()
    {
        var rows = await Rows(new ReportFilter());

        rows.GroupBy(r => (string)r[0])
            .Select(group => group.Sum(r => (decimal)r[4]))
            .ShouldAllBe(total => total == 100m);
    }

    [Test]
    public async Task ThreeGroupsWithTheSameCountStillAddUpToOneHundred()
    {
        // A third priority in the same zone leaves three groups of 33.3 %, which would add up to
        // 99.9 % if every group were rounded on its own.
        AddOrderToMarcoRoute(4, OrderPriority.Medium);

        var rows = await Rows(new ReportFilter(DistributionCenterId: 1));

        rows.Count.ShouldBe(3);
        rows.Sum(r => (decimal)r[4]).ShouldBe(100m);
        rows.Select(r => (decimal)r[4]).ShouldBe([33.4m, 33.3m, 33.3m]);
    }

    [TestCase(ComparisonOperator.LessThanOrEqual, "5", "1")]
    [TestCase(ComparisonOperator.GreaterThanOrEqual, "1", "3")]
    [TestCase(ComparisonOperator.Equal, "2", "5")]
    public async Task EveryOperatorCountsSatisfiedAndViolatedParameters(
        ComparisonOperator comparison,
        string satisfied,
        string violated)
    {
        // Marco's route has two orders, so its order count is 2.
        var parameter = new BalanceParameter
        {
            Name = "Cantidad de pedidos",
            Metric = BalanceMetric.OrderCount,
            Operator = comparison,
            AppliedValue = decimal.Parse(satisfied, CultureInfo.InvariantCulture),
            BalanceCriterionId = 1
        };
        _context.BalanceParameters.Add(parameter);
        _context.SaveChanges();

        var satisfiedRows = await Rows(new ReportFilter(DistributionCenterId: 1));

        satisfiedRows.ShouldAllBe(r => r[6].Equals(1) && r[7].Equals(1) && r[8].Equals(100m));

        parameter.AppliedValue = decimal.Parse(violated, CultureInfo.InvariantCulture);
        _context.SaveChanges();

        var violatedRows = await Rows(new ReportFilter(DistributionCenterId: 1));

        violatedRows.ShouldAllBe(r => r[6].Equals(0) && r[7].Equals(1) && r[8].Equals(0m));
    }

    [Test]
    public async Task AnOrderThatAppearsInTwoRoutesIsCountedOnce()
    {
        AddSecondRoute(FirstOrder);

        var rows = await Rows(new ReportFilter(DistributionCenterId: 1));

        rows.Count.ShouldBe(2);
        var low = rows.Single(r => r[2].Equals("Baja"));
        low[3].ShouldBe(1);
        low[4].ShouldBe(50m);
    }

    [Test]
    public async Task RoutesWhoseLatestReviewIsNotAnApprovalStillCountAsGenerated()
    {
        AddReview(_context, MarcoRoute, ReviewDecision.Rejected, Now);

        var rows = await Rows(new ReportFilter(DistributionCenterId: 1));

        rows.Sum(r => (int)r[3]).ShouldBe(2);
        rows.ShouldAllBe(r => r[5].Equals(1));
    }

    [TestCase("2026-12-01", "2026-12-01", new[] { "Centro A" })]
    [TestCase("2026-12-02", null, new[] { "Centro B" })]
    [TestCase(null, "2026-12-02", new[] { "Centro A", "Centro B" })]
    public async Task TheDateRangeIncludesBothDaysOfRouteCreation(string? from, string? to, string[] centers)
    {
        _context.Routes.Find(MarcoRoute)!.Created = new DateTimeOffset(2026, 12, 1, 23, 59, 0, TimeSpan.Zero);
        _context.Routes.Find(LuisRoute)!.Created = new DateTimeOffset(2026, 12, 2, 0, 0, 0, TimeSpan.Zero);
        _context.SaveChanges();
        _context.ChangeTracker.Clear();

        var rows = await Rows(new ReportFilter(From: Day(from), To: Day(to)));

        rows.Select(r => (string)r[0]).Distinct().ShouldBe(centers);
    }

    [Test]
    public async Task CoordinatorOnlySeesTheCentersWhereTheyAreAuthorized()
    {
        var rows = await Rows(new ReportFilter(), Ana, Roles.LogisticsCoordinator);

        rows.ShouldAllBe(r => r[0].Equals("Centro A"));
    }

    private static DateOnly? Day(string? text) =>
        text is null ? null : DateOnly.Parse(text, CultureInfo.InvariantCulture);

    /// <summary>Adds another approved route of Marco for the next day that carries an order again.</summary>
    private void AddSecondRoute(int orderId)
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

    /// <summary>Adds an order with the given priority to Marco's route and returns nothing.</summary>
    private void AddOrderToMarcoRoute(int orderId, OrderPriority priority)
    {
        _context.Orders.Add(new Order
        {
            Id = orderId,
            Description = $"Pedido {orderId}",
            Priority = priority,
            WeightKg = 1,
            EntryDate = new DateOnly(2026, 12, 1),
            DeadlineAt = Now.AddHours(2),
            Status = OrderStatus.InRoute,
            EntryCoordinatorId = Ana,
            DistributionCenterId = 1,
            StopId = 1
        });
        _context.SaveChanges();

        _context.Routes.Find(MarcoRoute)!.RouteOrders.Add(new RouteOrder { OrderId = orderId });
        _context.SaveChanges();
        _context.ChangeTracker.Clear();
    }

    private Task<IReadOnlyList<object[]>> Rows(
        ReportFilter filter,
        string userId = Sofia,
        string role = Roles.OperationsSupervisor) =>
        new CenterComparisonReport(_context, UserWith(userId, role), Evaluator())
            .GetRowsAsync(filter, CancellationToken.None);

    private static RouteBalanceParameterEvaluator Evaluator() =>
        new(new RouteBalanceMetricCalculator(
        [
            new OrderCountStrategy(),
            new DeliveryTypeProportionStrategy(),
            new ZoneCountStrategy(),
            new TotalWeightStrategy(),
            new StopCountStrategy()
        ]));
}
