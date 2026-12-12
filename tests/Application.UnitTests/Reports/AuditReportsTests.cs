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
/// The test data has Marco's route in center A and Luis's route in center B, both approved by Sofía
/// at 08:00. The base criterion gets two parameters here.
/// </summary>
public class AuditReportsTests
{
    private const string Sofia = "sofia";
    private const string Raul = "raul";

    private ApplicationDbContext _context = null!;

    [SetUp]
    public void SetUp()
    {
        _context = CreateContext();
        _context.BalanceParameters.AddRange(
            new BalanceParameter
            {
                Name = "Paquetería",
                Metric = BalanceMetric.DeliveryTypeProportion,
                Operator = ComparisonOperator.GreaterThanOrEqual,
                TargetDeliveryType = DeliveryType.Parcel,
                AppliedValue = 0.4m,
                BalanceCriterionId = 1
            },
            new BalanceParameter
            {
                Name = "Peso",
                Metric = BalanceMetric.TotalWeight,
                Operator = ComparisonOperator.LessThanOrEqual,
                AppliedValue = 10m,
                BalanceCriterionId = 1
            });
        _context.Routes.Find(MarcoRoute)!.Created = new DateTimeOffset(2026, 12, 1, 23, 59, 0, TimeSpan.Zero);
        _context.Routes.Find(LuisRoute)!.Created = new DateTimeOffset(2026, 12, 2, 0, 0, 0, TimeSpan.Zero);
        _context.SaveChanges();
        _context.ChangeTracker.Clear();
    }

    [TearDown]
    public void TearDown() => _context.Dispose();

    [Test]
    public async Task GeneratedRoutesHaveOneRowPerAppliedParameter()
    {
        var rows = await GeneratedRoutes(new ReportFilter(DistributionCenterId: 1));

        rows.Count.ShouldBe(2);
        rows[0].ShouldBe([
            MarcoRoute, "Centro A", "2026-12-01 23:59", "Ana Demo", "Aprobada", "Base", "Proporción de paquetería", "≥", 0.4m
        ]);
        rows[1].ShouldBe([
            MarcoRoute, "Centro A", "2026-12-01 23:59", "Ana Demo", "Aprobada", "Base", "Peso total (kg)", "≤", 10m
        ]);
    }

    [Test]
    public async Task GeneratedRoutesIncludeEveryStatusAndRoutesWithoutParameters()
    {
        _context.BalanceCriteria.Add(new BalanceCriterion { Id = 2, Name = "Vacío" });
        _context.Routes.Add(new Route { Id = 3, DistributionCenterId = 1, GeneratorCoordinatorId = Ana, BalanceCriterionId = 2, Created = Now });
        _context.SaveChanges();
        AddReview(_context, MarcoRoute, ReviewDecision.Rejected, Now);

        var rows = await GeneratedRoutes(new ReportFilter(DistributionCenterId: 1));

        rows.Select(r => (r[0], r[4])).Distinct().ShouldBe([(3, "Pendiente de aprobación"), (MarcoRoute, "Rechazada")]);
        rows.Count(r => r[0].Equals(3)).ShouldBe(1);
    }

    [TestCase("2026-12-01", "2026-12-01", new[] { MarcoRoute })]
    [TestCase("2026-12-02", null, new[] { LuisRoute })]
    [TestCase(null, "2026-12-02", new[] { LuisRoute, MarcoRoute })]
    public async Task GeneratedRoutesDateRangeIncludesBothDays(string? from, string? to, int[] expected)
    {
        var filter = new ReportFilter(From: Day(from), To: Day(to));

        (await GeneratedRoutes(filter)).Select(r => (int)r[0]).Distinct().ShouldBe(expected);
    }

    [Test]
    public async Task CoordinatorOnlySeesTheCentersWhereTheyAreAuthorized()
    {
        var routes = await GeneratedRoutes(new ReportFilter(), Ana, Roles.LogisticsCoordinator);
        var reviews = await ValidatedRoutes(new ReportFilter(), Ana, Roles.LogisticsCoordinator);

        routes.ShouldAllBe(r => r[1].Equals("Centro A"));
        reviews.ShouldHaveSingleItem()[2].ShouldBe("Centro A");
    }

    [Test]
    public async Task ValidatedRoutesListEveryReviewOfTheSupervisorInOrder()
    {
        AddReview(_context, MarcoRoute, ReviewDecision.Rejected, Now);
        AddReview(_context, MarcoRoute, ReviewDecision.Pending, Now.AddMinutes(1));
        _context.Reviews.Add(new Review { RouteId = MarcoRoute, Decision = ReviewDecision.Approved, SupervisorId = Raul, Created = Now.AddMinutes(2) });
        _context.SaveChanges();

        var rows = await ValidatedRoutes(new ReportFilter(DistributionCenterId: 1, SupervisorId: Sofia));

        rows.Count.ShouldBe(2);
        rows[0].ShouldBe(["Sofía Demo", MarcoRoute, "Centro A", "2026-12-02 08:00", "Aprobada", ""]);
        rows[1].ShouldBe(["Sofía Demo", MarcoRoute, "Centro A", "2026-12-02 12:00", "Rechazada", ""]);
    }

    [Test]
    public async Task ValidatedRoutesCanBeLimitedToApprovals()
    {
        AddReview(_context, MarcoRoute, ReviewDecision.Rejected, Now);

        var rows = await ValidatedRoutes(new ReportFilter(OnlyApproved: true));

        rows.Select(r => r[1]).ShouldBe([MarcoRoute, LuisRoute]);
        rows.ShouldAllBe(r => r[4].Equals("Aprobada"));
    }

    private static DateOnly? Day(string? text) => text is null ? null : DateOnly.Parse(text, System.Globalization.CultureInfo.InvariantCulture);

    private Task<IReadOnlyList<object[]>> GeneratedRoutes(ReportFilter filter, string userId = Sofia, string role = Roles.OperationsSupervisor) =>
        new GeneratedRoutesReport(_context, UserWith(userId, role), Names()).GetRowsAsync(filter, CancellationToken.None);

    private Task<IReadOnlyList<object[]>> ValidatedRoutes(ReportFilter filter, string userId = Sofia, string role = Roles.OperationsSupervisor) =>
        new ValidatedRoutesReport(_context, UserWith(userId, role), Names()).GetRowsAsync(filter, CancellationToken.None);

    private static IIdentityService Names()
    {
        var identity = new Mock<IIdentityService>();
        identity.Setup(i => i.GetFullNamesAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Dictionary<string, string> { [Ana] = "Ana Demo", [Sofia] = "Sofía Demo", [Raul] = "Raúl Demo" });
        return identity.Object;
    }
}
