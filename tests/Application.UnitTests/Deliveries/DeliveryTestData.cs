using Microsoft.EntityFrameworkCore;
using Moq;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Infrastructure.Data;

namespace Smart_Routes.Application.UnitTests.Deliveries;

/// <summary>In-memory database with two centers, each with a route of a different delivery person.</summary>
internal static class DeliveryTestData
{
    public const string Marco = "marco";
    public const string Luis = "luis";
    public const string Ana = "ana";

    public const int MarcoRoute = 1;
    public const int LuisRoute = 2;
    public const int FirstOrder = 1;
    public const int SecondOrder = 2;
    public const int LuisOrder = 3;

    public static readonly DateTimeOffset Now = new(2026, 12, 2, 12, 0, 0, TimeSpan.Zero);

    public static ApplicationDbContext CreateContext()
    {
        var context = new ApplicationDbContext(new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options);

        context.Zones.Add(new Zone { Id = 1, Name = "Centro" });
        context.Stops.AddRange(
            new Stop { Id = 1, Address = "Calle 23", ZoneId = 1 },
            new Stop { Id = 2, Address = "Calle 12", ZoneId = 1 });
        context.DistributionCenters.AddRange(
            new DistributionCenter { Id = 1, Name = "Centro A", LogisticsProgram = "Urbano" },
            new DistributionCenter { Id = 2, Name = "Centro B", LogisticsProgram = "Urbano" });
        context.CoordinatorCenters.Add(new CoordinatorCenter { CoordinatorId = Ana, DistributionCenterId = 1 });
        context.BalanceCriteria.Add(new BalanceCriterion { Id = 1, Name = "Base", Description = "Base" });

        context.Orders.AddRange(MakeOrder(FirstOrder, 1, 1), MakeOrder(SecondOrder, 1, 2), MakeOrder(LuisOrder, 2, 1));

        var marcoRoute = MakeRoute(MarcoRoute, 1, Marco, FirstOrder, SecondOrder);
        // The second order is visited first.
        marcoRoute.RouteStops.Add(new RouteStop { StopId = 2, VisitOrder = 1 });
        marcoRoute.RouteStops.Add(new RouteStop { StopId = 1, VisitOrder = 2 });
        context.Routes.AddRange(marcoRoute, MakeRoute(LuisRoute, 2, Luis, LuisOrder));

        context.SaveChanges();
        context.ChangeTracker.Clear();
        return context;
    }

    public static IUser UserWith(string id, string role)
    {
        var user = new Mock<IUser>();
        user.SetupGet(u => u.Id).Returns(id);
        user.SetupGet(u => u.Roles).Returns([role]);
        return user.Object;
    }

    public static void AddReview(ApplicationDbContext context, int routeId, ReviewDecision decision, DateTimeOffset created)
    {
        context.Reviews.Add(new Review { RouteId = routeId, Decision = decision, SupervisorId = "sofia", Created = created });
        context.SaveChanges();
        context.ChangeTracker.Clear();
    }

    /// <summary>Adds a request for the first order of Marco's route and returns its id.</summary>
    public static int AddRescheduling(ApplicationDbContext context, ReschedulingStatus status, DateTimeOffset requestDate)
    {
        var resolved = status == ReschedulingStatus.Resolved;
        var rescheduling = new Rescheduling
        {
            RouteId = MarcoRoute,
            OrderId = FirstOrder,
            Reason = "Calle cerrada",
            RequestDate = requestDate,
            Status = status,
            ManualResult = resolved ? ManualResolution.Rescheduled : null,
            ResolutionDate = resolved ? requestDate.AddMinutes(10) : null,
            ResolverCoordinatorId = Ana
        };
        context.Reschedulings.Add(rescheduling);
        context.SaveChanges();
        context.ChangeTracker.Clear();
        return rescheduling.Id;
    }

    public static void AddDelivery(ApplicationDbContext context, DeliveryResult result)
    {
        context.DeliveryRecords.Add(new DeliveryRecord { RouteId = MarcoRoute, OrderId = FirstOrder, Result = result, DeliveredAt = Now.AddHours(-2) });
        context.SaveChanges();
        context.ChangeTracker.Clear();
    }

    private static Order MakeOrder(int id, int centerId, int stopId) => new()
    {
        Id = id,
        Description = $"Pedido {id}",
        WeightKg = 1,
        EntryDate = new DateOnly(2026, 12, 1),
        DeadlineAt = Now.AddHours(2),
        Status = OrderStatus.InRoute,
        EntryCoordinatorId = Ana,
        DistributionCenterId = centerId,
        StopId = stopId
    };

    private static Route MakeRoute(int id, int centerId, string deliveryPersonId, params int[] orderIds)
    {
        var route = new Route
        {
            Id = id,
            ScheduledDate = new DateTimeOffset(2026, 12, 2, 0, 0, 0, TimeSpan.Zero),
            GeneratorCoordinatorId = Ana,
            DistributionCenterId = centerId,
            DeliveryPersonId = deliveryPersonId,
            BalanceCriterionId = 1
        };

        foreach (var orderId in orderIds)
        {
            route.RouteOrders.Add(new RouteOrder { OrderId = orderId });
        }

        route.Reviews.Add(new Review { Decision = ReviewDecision.Approved, SupervisorId = "sofia", Created = Now.AddHours(-4) });
        return route;
    }
}
