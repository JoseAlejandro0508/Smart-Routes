using Smart_Routes.Application.Common.Exceptions;
using Smart_Routes.Application.Dashboard.Queries.GetDashboardSummary;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;

namespace Smart_Routes.Application.FunctionalTests.Dashboard.Queries;

/// <summary>
/// Checks the summary against a real database: the unit tests use the in-memory provider, which
/// cannot tell whether EF Core can translate the projections to SQL. The seed builds one center
/// with a single approved route holding two orders, the first one already delivered.
/// </summary>
public class GetDashboardSummaryTests : TestBase
{
    private const string Password = "Testing1234!";

    [Test]
    public async Task AdministratorCountsEveryOrderAndTheApprovedRoute()
    {
        var (coordinatorId, supervisorId, driverId) = await CreateUserProfilesAsync();
        await SeedCenterAsync(coordinatorId, supervisorId, driverId);
        await TestApp.RunAsUserAsync("dashboard-admin@local", Password, [Roles.Administrator]);

        var summary = await TestApp.SendAsync(new GetDashboardSummaryQuery());

        summary.TotalOrders.ShouldBe(2);
        summary.ActiveRoutes.ShouldBe(1);
        summary.PendingDeliveries.ShouldBe(1);
        summary.CompletedDeliveries.ShouldBe(1);
    }

    [Test]
    public async Task CoordinatorOnlyCountsTheCentersWhereTheyAreAuthorized()
    {
        var supervisorId = await CreateSupervisorAsync();
        var driverId = await CreateDriverAsync();
        // The coordinator signs in last, so they are the user of the request.
        var coordinatorId = await CreateCoordinatorAsync();
        await SeedCenterAsync(coordinatorId, supervisorId, driverId);

        var summary = await TestApp.SendAsync(new GetDashboardSummaryQuery());

        summary.TotalOrders.ShouldBe(2);
        summary.ActiveRoutes.ShouldBe(1);
        summary.PendingDeliveries.ShouldBe(1);
        summary.CompletedDeliveries.ShouldBe(1);
    }

    [Test]
    public async Task CoordinatorWithoutAuthorizedCentersGetsAnEmptySummary()
    {
        await TestApp.RunAsUserAsync("dashboard-lonely@local", Password, [Roles.LogisticsCoordinator]);

        var summary = await TestApp.SendAsync(new GetDashboardSummaryQuery());

        summary.TotalOrders.ShouldBe(0);
        summary.ActiveRoutes.ShouldBe(0);
        summary.PendingDeliveries.ShouldBe(0);
        summary.CompletedDeliveries.ShouldBe(0);
    }

    [Test]
    public async Task DeliveryPersonOnlyCountsTheirAssignedCenterAndTheirOwnRoute()
    {
        var supervisorId = await CreateSupervisorAsync();
        var coordinatorId = await CreateCoordinatorAsync();
        // The driver signs in last, so they are the user of the request.
        var driverId = await CreateDriverAsync();
        await SeedCenterAsync(coordinatorId, supervisorId, driverId);

        var summary = await TestApp.SendAsync(new GetDashboardSummaryQuery());

        summary.TotalOrders.ShouldBe(2);
        summary.ActiveRoutes.ShouldBe(1);
        summary.PendingDeliveries.ShouldBe(1);
        summary.CompletedDeliveries.ShouldBe(1);
    }

    [Test]
    public async Task UserWithoutARoleOfTheDashboardIsRejected()
    {
        await TestApp.RunAsDefaultUserAsync();

        var action = () => TestApp.SendAsync(new GetDashboardSummaryQuery());

        await Should.ThrowAsync<ForbiddenAccessException>(action);
    }

    /// <summary>Creates the coordinator, supervisor and driver used by a seed, in that order.</summary>
    private static async Task<(string CoordinatorId, string SupervisorId, string DriverId)> CreateUserProfilesAsync()
    {
        var coordinatorId = await CreateCoordinatorAsync();
        var supervisorId = await CreateSupervisorAsync();
        var driverId = await CreateDriverAsync();
        return (coordinatorId, supervisorId, driverId);
    }

    private static Task<string> CreateCoordinatorAsync() =>
        CreateWithProfileAsync(
            "dashboard-coordinator@local",
            Roles.LogisticsCoordinator,
            id => new LogisticsCoordinator { Id = id, Specialty = "Urbana" });

    private static Task<string> CreateSupervisorAsync() =>
        CreateWithProfileAsync(
            "dashboard-supervisor@local",
            Roles.OperationsSupervisor,
            id => new OperationsSupervisor { Id = id, ControlArea = "Centro" });

    private static Task<string> CreateDriverAsync() =>
        CreateWithProfileAsync(
            "dashboard-driver@local",
            Roles.DeliveryPerson,
            id => new DeliveryPerson { Id = id, DateOfBirth = new DateOnly(1995, 5, 20), Fleet = "Flota Centro" });

    private static async Task<string> CreateWithProfileAsync<TProfile>(string email, string role, Func<string, TProfile> profile)
        where TProfile : class
    {
        var id = await TestApp.RunAsUserAsync(email, Password, [role]);
        await TestApp.AddAsync(profile(id));
        return id;
    }

    /// <summary>Builds one center with an approved route of two orders, the first one delivered.</summary>
    private static async Task SeedCenterAsync(string coordinatorId, string supervisorId, string driverId)
    {
        var zone = new Zone { Name = "Centro" };
        await TestApp.AddAsync(zone);

        var center = new DistributionCenter { Name = "Centro Prueba", LogisticsProgram = "Urbano" };
        center.CoveredZones.Add(new CenterZone { ZoneId = zone.Id });
        center.AuthorizedCoordinators.Add(new CoordinatorCenter { CoordinatorId = coordinatorId });
        center.AssignedDeliveryPersons.Add(new DeliveryPersonCenter { DeliveryPersonId = driverId });
        await TestApp.AddAsync(center);

        var stop = new Stop { Address = "Calle 23 #456", ZoneId = zone.Id };
        await TestApp.AddAsync(stop);

        var route = new Route
        {
            ScheduledDate = new DateTimeOffset(DateTime.UtcNow.Date, TimeSpan.Zero),
            GeneratorCoordinatorId = coordinatorId,
            DistributionCenterId = center.Id,
            DeliveryPersonId = driverId,
            BalanceCriterion = new BalanceCriterion { Name = "Equilibrio base", Description = "Criterio de prueba" }
        };
        route.RouteOrders.Add(new RouteOrder { Order = MakeOrder(coordinatorId, center.Id, stop.Id, "Paquete de repuestos") });
        // The duplicate-prevention key (center, stop, type, description, day) rejects two equal orders.
        route.RouteOrders.Add(new RouteOrder { Order = MakeOrder(coordinatorId, center.Id, stop.Id, "Documentos de contrato") });
        route.RouteStops.Add(new RouteStop { StopId = stop.Id, VisitOrder = 1 });
        route.Reviews.Add(new Review { Decision = ReviewDecision.Approved, SupervisorId = supervisorId });
        await TestApp.AddAsync(route);

        // The first order of the route is the only one with a successful delivery record.
        var delivered = route.RouteOrders.First();
        await TestApp.AddAsync(new DeliveryRecord
        {
            RouteId = delivered.RouteId,
            OrderId = delivered.OrderId,
            Result = DeliveryResult.Successful,
            DeliveredAt = DateTimeOffset.UtcNow
        });
    }

    /// <summary>An order of the seeded center, already taken by a route; the description makes it unique.</summary>
    private static Order MakeOrder(string coordinatorId, int centerId, int stopId, string description) => new()
    {
        Description = description,
        DeliveryType = DeliveryType.Parcel,
        Priority = OrderPriority.Urgent,
        WeightKg = 1m,
        EntryDate = DateOnly.FromDateTime(DateTime.UtcNow),
        DeadlineAt = DateTimeOffset.UtcNow.AddDays(1),
        EntryCoordinatorId = coordinatorId,
        DistributionCenterId = centerId,
        StopId = stopId,
        Status = OrderStatus.InRoute
    };
}
