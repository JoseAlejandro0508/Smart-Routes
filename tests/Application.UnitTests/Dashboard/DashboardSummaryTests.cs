using NUnit.Framework;
using Shouldly;
using Smart_Routes.Application.Dashboard.Queries.GetDashboardSummary;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Infrastructure.Data;
using static Smart_Routes.Application.UnitTests.Deliveries.DeliveryTestData;

namespace Smart_Routes.Application.UnitTests.Dashboard;

/// <summary>
/// The shared test data has Marco's approved route in center A (orders 1 and 2) and Luis's approved
/// route in center B (order 3). Ana is authorized only in center A and Marco only drives his own route.
/// </summary>
public class DashboardSummaryTests
{
    private ApplicationDbContext _context = null!;

    [SetUp]
    public void SetUp()
    {
        _context = CreateContext();
        _context.DeliveryPersonCenters.Add(
            new DeliveryPersonCenter { DeliveryPersonId = Marco, DistributionCenterId = 1 });
        _context.SaveChanges();
        _context.ChangeTracker.Clear();
        // Order 1 of Marco's route is the only one delivered (AddDelivery saves the record).
        AddDelivery(_context, DeliveryResult.Successful);
    }

    [TearDown]
    public void TearDown() => _context.Dispose();

    [Test]
    public async Task AdministratorCountsEveryOrderAndEveryApprovedRoute()
    {
        var summary = await SummaryFor("root", Roles.Administrator);

        summary.TotalOrders.ShouldBe(3);
        summary.ActiveRoutes.ShouldBe(2);
        summary.PendingDeliveries.ShouldBe(2);
        summary.CompletedDeliveries.ShouldBe(1);
    }

    [Test]
    public async Task SupervisorSeesTheSameTotalsAsTheAdministrator()
    {
        var summary = await SummaryFor("susana", Roles.OperationsSupervisor);

        summary.TotalOrders.ShouldBe(3);
        summary.ActiveRoutes.ShouldBe(2);
        summary.PendingDeliveries.ShouldBe(2);
        summary.CompletedDeliveries.ShouldBe(1);
    }

    [Test]
    public async Task CoordinatorOnlyCountsTheCentersWhereTheyAreAuthorized()
    {
        var summary = await SummaryFor(Ana, Roles.LogisticsCoordinator);

        summary.TotalOrders.ShouldBe(2);
        summary.ActiveRoutes.ShouldBe(1);
        summary.PendingDeliveries.ShouldBe(1);
        summary.CompletedDeliveries.ShouldBe(1);
    }

    [Test]
    public async Task CoordinatorWithoutCentersGetsEmptySummary()
    {
        var summary = await SummaryFor("raul", Roles.LogisticsCoordinator);

        summary.TotalOrders.ShouldBe(0);
        summary.ActiveRoutes.ShouldBe(0);
        summary.PendingDeliveries.ShouldBe(0);
        summary.CompletedDeliveries.ShouldBe(0);
    }

    [Test]
    public async Task DeliveryPersonOnlyCountsTheirOwnRoutesAndTheirCenters()
    {
        var summary = await SummaryFor(Marco, Roles.DeliveryPerson);

        summary.TotalOrders.ShouldBe(2);
        summary.ActiveRoutes.ShouldBe(1);
        summary.PendingDeliveries.ShouldBe(1);
        summary.CompletedDeliveries.ShouldBe(1);
    }

    [Test]
    public async Task RouteThatIsNotApprovedAnymoreIsNotActive()
    {
        AddReview(_context, LuisRoute, ReviewDecision.Rejected, Now.AddMinutes(1));

        var summary = await SummaryFor("root", Roles.Administrator);

        summary.ActiveRoutes.ShouldBe(1);
        summary.PendingDeliveries.ShouldBe(1);
        summary.CompletedDeliveries.ShouldBe(1);
        summary.TotalOrders.ShouldBe(3);
    }

    [Test]
    public async Task FailedDeliveryIsNeitherPendingNorCompleted()
    {
        // An attempted delivery that failed has a record, so it is no longer pending, but it did
        // not complete either: it is outside both indicators, exactly as the center report counts it.
        var record = _context.DeliveryRecords.Single();
        record.Result = DeliveryResult.Failed;
        _context.SaveChanges();
        _context.ChangeTracker.Clear();

        var summary = await SummaryFor("root", Roles.Administrator);

        summary.ActiveRoutes.ShouldBe(2);
        summary.PendingDeliveries.ShouldBe(2);
        summary.CompletedDeliveries.ShouldBe(0);
    }

    [Test]
    public async Task GeneratedAtIsTheCurrentUtcTime()
    {
        var before = DateTimeOffset.UtcNow;

        var summary = await SummaryFor("root", Roles.Administrator);

        summary.GeneratedAt.ShouldBeInRange(
            before.AddSeconds(-5),
            DateTimeOffset.UtcNow.AddSeconds(5));
    }

    private Task<DashboardSummaryDto> SummaryFor(string userId, string role) =>
        new GetDashboardSummaryQueryHandler(_context, UserWith(userId, role))
            .Handle(new GetDashboardSummaryQuery(), CancellationToken.None);
}
