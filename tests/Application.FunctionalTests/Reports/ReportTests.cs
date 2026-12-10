using Smart_Routes.Application.Reports.Queries.GetReport;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;

namespace Smart_Routes.Application.FunctionalTests.Reports;

/// <summary>
/// Runs the two reports added for REP-01 against a real database. The unit tests use the in-memory
/// provider, which cannot tell whether EF Core can translate the includes and the projections to SQL.
/// </summary>
public class ReportTests : TestBase
{
    private const string Password = "Testing1234!";

    [Test]
    public async Task CenterComparisonDistributesTheOrdersAndEvaluatesTheParameters()
    {
        var profiles = await CreateProfilesAsync();
        await SeedCenterAsync(profiles);
        await TestApp.RunAsUserAsync("reports-admin@local", Password, [Roles.Administrator]);

        var report = await TestApp.SendAsync(new GetReportQuery { ReportId = "center-comparison" });

        report.Id.ShouldBe("center-comparison");
        report.Rows.Count.ShouldBe(2);
        report.Rows.Sum(row => (decimal)row["% de pedidos del centro"]).ShouldBe(100m);
        report.Rows.ShouldAllBe(row =>
            (int)row["Parámetros evaluados"] == 1 &&
            (int)row["Parámetros cumplidos"] == 1 &&
            (decimal)row["% de cumplimiento"] == 100m);
    }

    [Test]
    public async Task PriorityCorrelationReturnsTheThreeAnalyses()
    {
        var profiles = await CreateProfilesAsync();
        await SeedCenterAsync(profiles);
        await TestApp.RunAsUserAsync("reports-admin@local", Password, [Roles.Administrator]);

        var report = await TestApp.SendAsync(new GetReportQuery { ReportId = "priority-correlation" });

        report.Id.ShouldBe("priority-correlation");
        report.Rows
            .Select(row => (string)row["Análisis"])
            .Distinct()
            .ShouldBe(["Top incumplimientos", "Comparación con flota", "Correlación de prioridad"]);

        // The urgent order failed: it is the worst order and it lowers the rate of the driver.
        var worst = report.Rows.Single(row => (string)row["Análisis"] == "Top incumplimientos");
        worst["Incumplimientos (I)"].ShouldBe(1);
        worst["Tasa I/A (%)"].ShouldBe(100m);

        // Baja = 1 with a 100 % on-time rate and Urgente = 3 with 0 % gives a perfect inverse correlation.
        var correlation = report.Rows.Single(row => (string)row["Análisis"] == "Correlación de prioridad");
        correlation["Coeficiente de Spearman"].ShouldBe(-1m);
    }

    /// <summary>Creates the coordinator, supervisor and driver the seeded route needs.</summary>
    private static async Task<Profiles> CreateProfilesAsync()
    {
        var coordinatorId = await TestApp.RunAsUserAsync("reports-coordinator@local", Password, [Roles.LogisticsCoordinator]);
        await TestApp.AddAsync(new LogisticsCoordinator { Id = coordinatorId, Specialty = "Urbana" });

        var supervisorId = await TestApp.RunAsUserAsync("reports-supervisor@local", Password, [Roles.OperationsSupervisor]);
        await TestApp.AddAsync(new OperationsSupervisor { Id = supervisorId, ControlArea = "Centro" });

        var driverId = await TestApp.RunAsUserAsync("reports-driver@local", Password, [Roles.DeliveryPerson]);
        await TestApp.AddAsync(new DeliveryPerson
        {
            Id = driverId,
            DateOfBirth = new DateOnly(1995, 5, 20),
            Fleet = "Flota Centro"
        });

        return new Profiles(coordinatorId, supervisorId, driverId);
    }

    /// <summary>
    /// Builds one center with an approved route of two orders: the low priority one was delivered on
    /// time and the urgent one failed and has a rescheduling request.
    /// </summary>
    private static async Task SeedCenterAsync(Profiles profiles)
    {
        var zone = new Zone { Name = "Centro" };
        await TestApp.AddAsync(zone);

        var center = new DistributionCenter { Name = "Centro Reportes", LogisticsProgram = "Urbano" };
        center.CoveredZones.Add(new CenterZone { ZoneId = zone.Id });
        // An approval assigns the delivery person for the day, so they must work in the center.
        center.AssignedDeliveryPersons.Add(new DeliveryPersonCenter { DeliveryPersonId = profiles.DriverId });
        await TestApp.AddAsync(center);

        var stop = new Stop { Address = "Calle 23 #456", ZoneId = zone.Id };
        await TestApp.AddAsync(stop);

        var criterion = new BalanceCriterion { Name = "Criterio de reportes", Description = "Criterio de prueba" };
        criterion.Parameters.Add(new BalanceParameter
        {
            Name = "Al menos un pedido",
            Metric = BalanceMetric.OrderCount,
            Operator = ComparisonOperator.GreaterThanOrEqual,
            AppliedValue = 1m
        });
        await TestApp.AddAsync(criterion);

        // The duplicate-prevention key (center, stop, type, description, day) rejects two equal orders.
        var low = MakeOrder(profiles.CoordinatorId, center.Id, stop.Id, "Pedido de baja prioridad", OrderPriority.Low);
        var urgent = MakeOrder(profiles.CoordinatorId, center.Id, stop.Id, "Pedido urgente", OrderPriority.Urgent);
        await TestApp.AddAsync(low);
        await TestApp.AddAsync(urgent);

        var route = new Route
        {
            ScheduledDate = new DateTimeOffset(DateTime.UtcNow.Date, TimeSpan.Zero),
            GeneratorCoordinatorId = profiles.CoordinatorId,
            DistributionCenterId = center.Id,
            DeliveryPersonId = profiles.DriverId,
            BalanceCriterionId = criterion.Id
        };
        route.RouteOrders.Add(new RouteOrder { OrderId = low.Id });
        route.RouteOrders.Add(new RouteOrder { OrderId = urgent.Id });
        route.RouteStops.Add(new RouteStop { StopId = stop.Id, VisitOrder = 1 });
        route.Reviews.Add(new Review { Decision = ReviewDecision.Approved, SupervisorId = profiles.SupervisorId });
        await TestApp.AddAsync(route);

        await TestApp.AddAsync(new DeliveryRecord
        {
            RouteId = route.Id,
            OrderId = low.Id,
            Result = DeliveryResult.Successful,
            DeliveredAt = DateTimeOffset.UtcNow
        });

        await TestApp.AddAsync(new DeliveryRecord
        {
            RouteId = route.Id,
            OrderId = urgent.Id,
            Result = DeliveryResult.Failed,
            DeliveredAt = DateTimeOffset.UtcNow
        });

        await TestApp.AddAsync(new Rescheduling
        {
            RouteId = route.Id,
            OrderId = urgent.Id,
            Reason = "Calle cerrada",
            RequestDate = DateTimeOffset.UtcNow,
            Status = ReschedulingStatus.Pending,
            ResolverCoordinatorId = profiles.CoordinatorId
        });
    }

    private static Order MakeOrder(string coordinatorId, int centerId, int stopId, string description, OrderPriority priority) => new()
    {
        Description = description,
        DeliveryType = DeliveryType.Parcel,
        Priority = priority,
        WeightKg = 1m,
        EntryDate = DateOnly.FromDateTime(DateTime.UtcNow),
        DeadlineAt = DateTimeOffset.UtcNow.AddDays(1),
        EntryCoordinatorId = coordinatorId,
        DistributionCenterId = centerId,
        StopId = stopId,
        Status = OrderStatus.InRoute
    };

    /// <summary>Identifiers of the users that act as coordinator, supervisor and driver.</summary>
    private sealed record Profiles(string CoordinatorId, string SupervisorId, string DriverId);
}
