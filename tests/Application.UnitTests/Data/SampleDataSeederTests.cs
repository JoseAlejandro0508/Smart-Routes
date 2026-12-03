using Microsoft.EntityFrameworkCore;
using Moq;
using NUnit.Framework;
using Shouldly;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Reports;
using Smart_Routes.Application.Reports.Definitions;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Domain.Routing;
using Smart_Routes.Infrastructure.Data;
using Smart_Routes.Infrastructure.Data.Interceptors;
using static Smart_Routes.Application.UnitTests.Deliveries.DeliveryTestData;
using RouteStatus = Smart_Routes.Domain.Enums.RouteStatus;

namespace Smart_Routes.Application.UnitTests.Data;

/// <summary>
/// The seeder writes the rows directly, so these tests check that the data respects the restrictions
/// of the database design that are not enforced by its tables (section 3 of the report).
/// </summary>
public class SampleDataSeederTests
{
    private static readonly SampleUsers Users = new("ana", "pedro", "sofia", "raul", "marco", "laura", "diego", "elena");

    // Just after midnight: the least time there can be between yesterday's events and now.
    private static readonly DateTimeOffset SeedTime = new(2026, 12, 3, 0, 1, 0, TimeSpan.Zero);

    private ApplicationDbContext _context = null!;

    [SetUp]
    public async Task SetUp()
    {
        var clock = new Mock<TimeProvider>();
        clock.Setup(c => c.GetUtcNow()).Returns(SeedTime);

        _context = new ApplicationDbContext(new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .AddInterceptors(new AuditableEntityInterceptor(Mock.Of<IUser>(), clock.Object))
            .Options);

        await Seed();
    }

    [TearDown]
    public void TearDown() => _context.Dispose();

    [Test]
    public async Task HasEnoughDataToTryEveryFlow()
    {
        var orders = await _context.Orders.ToListAsync();
        var fleets = await _context.DeliveryPersons.Select(p => p.Fleet).Distinct().ToListAsync();
        var routes = await LoadRoutes();

        // The basic demo data adds 3 more stops and 3 more orders.
        (await _context.DistributionCenters.CountAsync()).ShouldBe(3);
        (await _context.Zones.CountAsync()).ShouldBe(8);
        (await _context.Stops.CountAsync()).ShouldBe(17);
        orders.Count.ShouldBe(65);
        fleets.Count.ShouldBe(2);
        orders.Select(o => (o.DeliveryType, o.Priority)).Distinct().Count().ShouldBe(9);
        orders.Select(o => o.Status).Distinct().Count().ShouldBe(4);
        routes.Select(r => RouteStatusRules.From(r.Reviews)).Distinct().Count().ShouldBe(4);
        routes.SelectMany(r => r.RouteOrders).Where(ro => ro.Rescheduling != null)
            .Select(ro => ro.Rescheduling!.Status).Distinct().Count().ShouldBe(3);
    }

    [Test]
    public async Task SeedingTwiceDoesNotDuplicateData()
    {
        var before = await CountRows();

        await Seed();

        (await CountRows()).ShouldBe(before);
    }

    [Test]
    public async Task ReusesTheCenterAndTheZonesOfTheBasicDemoData()
    {
        await using var context = new ApplicationDbContext(new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options);
        var zone = new Zone { Name = "Centro" };
        var center = new DistributionCenter { Name = "Centro Habana", LogisticsProgram = "Programa urbano" };
        center.CoveredZones.Add(new CenterZone { Zone = zone });
        center.AuthorizedCoordinators.Add(new CoordinatorCenter { CoordinatorId = Users.Ana });
        center.AssignedDeliveryPersons.Add(new DeliveryPersonCenter { DeliveryPersonId = Users.Marco });
        context.AddRange(zone, center);
        await context.SaveChangesAsync();
        context.ChangeTracker.Clear();

        await new SampleDataSeeder(context, Users, SeedTime).SeedAsync();

        (await context.DistributionCenters.CountAsync()).ShouldBe(3);
        (await context.Zones.CountAsync()).ShouldBe(8);
        (await context.CenterZones.CountAsync(cz => cz.DistributionCenterId == center.Id)).ShouldBe(3);
    }

    [Test]
    public async Task RoutesOnlyHaveOrdersOfTheirCenterAndTheStopsOfThoseOrders()
    {
        var coveredZones = await _context.CenterZones.ToListAsync();

        foreach (var route in await LoadRoutes())
        {
            route.RouteOrders.ShouldNotBeEmpty();
            route.RouteOrders.ShouldAllBe(ro => ro.Order.DistributionCenterId == route.DistributionCenterId);
            route.RouteStops.Select(rs => rs.StopId).ShouldBe(route.RouteOrders.Select(ro => ro.Order.StopId).Distinct(), ignoreOrder: true);
            route.RouteStops.Select(rs => rs.VisitOrder).Order().ShouldBe(Enumerable.Range(1, route.RouteStops.Count));
            route.RouteStops.ShouldAllBe(rs => coveredZones.Any(
                cz => cz.DistributionCenterId == route.DistributionCenterId && cz.ZoneId == rs.Stop.ZoneId));
        }
    }

    [Test]
    public async Task UsersWorkInTheCentersOfTheirRoutesAndOrders()
    {
        var coordinators = (await _context.CoordinatorCenters.ToListAsync()).Select(c => (c.CoordinatorId, c.DistributionCenterId)).ToList();
        var deliveryPersons = (await _context.DeliveryPersonCenters.ToListAsync()).Select(d => (d.DeliveryPersonId, d.DistributionCenterId)).ToList();
        var routes = await LoadRoutes();

        (await _context.Orders.ToListAsync()).ShouldAllBe(o => coordinators.Contains(new(o.EntryCoordinatorId, o.DistributionCenterId)));
        routes.ShouldAllBe(r => coordinators.Contains(new(r.GeneratorCoordinatorId, r.DistributionCenterId)));
        routes.ShouldAllBe(r => deliveryPersons.Contains(new(r.DeliveryPersonId!, r.DistributionCenterId)));
        routes.SelectMany(r => r.RouteOrders.Where(ro => ro.Rescheduling != null).Select(ro => (ro.Rescheduling!.ResolverCoordinatorId, r.DistributionCenterId)))
            .ShouldAllBe(pair => coordinators.Contains(pair));
        routes.Where(IsFinal).GroupBy(r => (r.DeliveryPersonId, r.ScheduledDate)).ShouldAllBe(g => g.Count() == 1);
    }

    [Test]
    public async Task DatesFollowTheOrderOfTheProcessAndAreNotInTheFuture()
    {
        foreach (var route in await LoadRoutes())
        {
            route.Created.ShouldBeLessThan(SeedTime);
            route.ScheduledDate.UtcDateTime.Date.ShouldBeGreaterThanOrEqualTo(route.Created.UtcDateTime.Date);
            route.Reviews.ShouldAllBe(v => v.Created > route.Created && v.Created < SeedTime);
            route.Reviews.Where(v => v.Decision == ReviewDecision.Rejected).ShouldAllBe(v => !string.IsNullOrWhiteSpace(v.Observations));

            if (route.OriginReview is not null)
            {
                route.Created.ShouldBeGreaterThan(route.OriginReview.Created);
                route.BalanceCriterionId.ShouldBe(route.OriginReview.BalanceCriterioId!.Value);
            }

            foreach (var order in route.RouteOrders.Select(ro => ro.Order))
            {
                order.EntryDate.ShouldBeLessThanOrEqualTo(DateOnly.FromDateTime(route.Created.UtcDateTime));
                DateOnly.FromDateTime(order.DeadlineAt.UtcDateTime).ShouldBeGreaterThanOrEqualTo(order.EntryDate);
            }
        }
    }

    [Test]
    public async Task DeliveriesAndReschedulingsBelongToFinalRoutesAndHaveValidDates()
    {
        foreach (var route in await LoadRoutes())
        {
            foreach (var item in route.RouteOrders.Where(ro => ro.DeliveryRecord is not null || ro.Rescheduling is not null))
            {
                IsFinal(route).ShouldBeTrue();
                var approvedAt = route.Reviews.Max(v => v.Created);

                if (item.DeliveryRecord is { } record)
                {
                    record.DeliveredAt.ShouldBeGreaterThanOrEqualTo(DeliveryRules.EarliestDelivery(route.ScheduledDate, approvedAt));
                    record.DeliveredAt.ShouldBeLessThan(SeedTime);
                }

                if (item.Rescheduling is { } request)
                {
                    item.DeliveryRecord?.Result.ShouldBe(DeliveryResult.Failed);
                    request.RequestDate.ShouldBeGreaterThan(approvedAt);
                    request.RequestDate.ShouldBeLessThan(SeedTime);
                    request.RequestDate.ShouldBeGreaterThanOrEqualTo(item.DeliveryRecord?.DeliveredAt ?? approvedAt);
                    (request.Status == ReschedulingStatus.Resolved).ShouldBe(request.ManualResult is not null);
                    (request.ResolutionDate is not null).ShouldBe(request.ManualResult is not null);
                    (request.ResolutionDate ?? DateTimeOffset.MaxValue).ShouldBeGreaterThan(request.RequestDate);
                }
            }
        }
    }

    [Test]
    public async Task OrdersAreInASingleCurrentRouteAndTheirStatusMatchesTheirHistory()
    {
        var routes = await LoadRoutes();

        foreach (var order in await _context.Orders.ToListAsync())
        {
            var history = routes
                .OrderBy(r => r.Created)
                .Where(r => RouteStatusRules.From(r.Reviews) is RouteStatus.Approved or RouteStatus.PendingApproval)
                .SelectMany(r => r.RouteOrders.Where(ro => ro.OrderId == order.Id))
                .ToList();

            history.Count(ro => ro.DeliveryRecord is null).ShouldBeLessThanOrEqualTo(1, order.Description);

            // An order only goes to another route after its rescheduling was resolved.
            history.SkipLast(1).ShouldAllBe(ro => ro.Rescheduling != null && ro.Rescheduling.Status == ReschedulingStatus.Resolved);

            order.Status.ShouldBe(ExpectedStatus(history.LastOrDefault()), order.Description);
        }
    }

    [Test]
    public async Task ReportsReturnRowsWithEveryDeliveryResult()
    {
        var user = UserWith(Users.Sofia, Roles.OperationsSupervisor);
        var identity = new Mock<IIdentityService>();
        identity.Setup(i => i.GetFullNamesAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Dictionary<string, string>());

        IReport[] reports =
        [
            new GeneratedRoutesReport(_context, user, identity.Object),
            new ManagedOrdersReport(_context, user),
            new ValidatedRoutesReport(_context, user, identity.Object),
            new DeliveryPerformanceReport(_context, user, identity.Object)
        ];
        foreach (var report in reports)
        {
            (await report.GetRowsAsync(new ReportFilter(), CancellationToken.None)).ShouldNotBeEmpty(report.Id);
        }

        var items = (await LoadRoutes()).Where(IsFinal).SelectMany(r => r.RouteOrders).ToList();
        items.ShouldContain(ro => DeliveryRules.IsOnTime(ro.DeliveryRecord, ro.Order.DeadlineAt));
        items.ShouldContain(ro => ro.DeliveryRecord != null && ro.DeliveryRecord.Result == DeliveryResult.Successful && ro.DeliveryRecord.DeliveredAt > ro.Order.DeadlineAt);
        items.ShouldContain(ro => ro.DeliveryRecord != null && ro.DeliveryRecord.Result == DeliveryResult.Failed);
        items.ShouldContain(ro => ro.DeliveryRecord == null);
        items.GroupBy(ro => ro.OrderId).Max(g => g.Count()).ShouldBe(3);
    }

    private static OrderStatus ExpectedStatus(RouteOrder? last)
    {
        if (last is null)
        {
            return OrderStatus.Pending;
        }

        if (last.DeliveryRecord?.Result == DeliveryResult.Successful)
        {
            return OrderStatus.Delivered;
        }

        return last.Rescheduling?.ManualResult switch
        {
            null => OrderStatus.InRoute,
            ManualResolution.ReturnedToWarehouse => OrderStatus.Returned,
            _ => OrderStatus.Pending
        };
    }

    private static bool IsFinal(Route route) => RouteStatusRules.From(route.Reviews) == RouteStatus.Approved;

    private async Task Seed()
    {
        await new SampleDataSeeder(_context, Users, SeedTime).SeedAsync();
        _context.ChangeTracker.Clear();
    }

    private async Task<int[]> CountRows() =>
    [
        await _context.DistributionCenters.CountAsync(),
        await _context.Zones.CountAsync(),
        await _context.Stops.CountAsync(),
        await _context.Orders.CountAsync(),
        await _context.Routes.CountAsync(),
        await _context.Reviews.CountAsync(),
        await _context.DeliveryRecords.CountAsync(),
        await _context.Reschedulings.CountAsync(),
        await _context.BalanceCriteria.CountAsync()
    ];

    private Task<List<Route>> LoadRoutes() => _context.Routes
        .Include(r => r.Reviews)
        .Include(r => r.OriginReview)
        .Include(r => r.RouteStops).ThenInclude(rs => rs.Stop)
        .Include(r => r.RouteOrders).ThenInclude(ro => ro.Order)
        .Include(r => r.RouteOrders).ThenInclude(ro => ro.DeliveryRecord)
        .Include(r => r.RouteOrders).ThenInclude(ro => ro.Rescheduling)
        .ToListAsync();
}
