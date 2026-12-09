using Smart_Routes.Application.Common.Exceptions;
using Smart_Routes.Application.Orders.Commands.CreateOrder;
using Smart_Routes.Application.Orders.Commands.UpdateOrderClassification;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;

namespace Smart_Routes.Application.FunctionalTests.Orders.Commands;

/// <summary>
/// RF-07 against a real database: the unit tests use the in-memory provider, which neither enforces
/// the duplicate-prevention index nor tells whether the update reaches SQL Server. Only the
/// coordinator who entered the order can reclassify it, and only while it is still pending.
/// </summary>
public class UpdateOrderClassificationTests : TestBase
{
    private const string Password = "Testing1234!";

    [Test]
    public async Task CoordinatorReclassifiesTheirPendingOrder()
    {
        var coordinatorId = await CreateCoordinatorAsync("classification-owner@local");
        var (centerId, firstStop, secondStop) = await SeedCenterAsync(coordinatorId);

        var orderId = await TestApp.SendAsync(new CreateOrderCommand
        {
            Description = "Pedido clasificable",
            DeliveryType = DeliveryType.Parcel,
            Priority = OrderPriority.Low,
            WeightKg = 2m,
            EntryDate = Today,
            DeadlineAt = DateTimeOffset.UtcNow.AddDays(1),
            DistributionCenterId = centerId,
            StopId = firstStop
        });

        await TestApp.SendAsync(new UpdateOrderClassificationCommand
        {
            Id = orderId,
            Priority = OrderPriority.Urgent,
            DeliveryType = DeliveryType.Perishable,
            StopId = secondStop
        });

        var order = await TestApp.FindAsync<Order>(orderId);

        order.ShouldNotBeNull();
        order!.Priority.ShouldBe(OrderPriority.Urgent);
        order.DeliveryType.ShouldBe(DeliveryType.Perishable);
        order.StopId.ShouldBe(secondStop);
    }

    [Test]
    public async Task AnotherCoordinatorOfTheSameCenterCannotReclassify()
    {
        var ownerId = await CreateCoordinatorAsync("classification-owner2@local");
        var (centerId, firstStop, _) = await SeedCenterAsync(ownerId);

        var orderId = await TestApp.SendAsync(new CreateOrderCommand
        {
            Description = "Pedido del dueño",
            DeliveryType = DeliveryType.Parcel,
            Priority = OrderPriority.Low,
            WeightKg = 1m,
            EntryDate = Today,
            DeadlineAt = DateTimeOffset.UtcNow.AddDays(1),
            DistributionCenterId = centerId,
            StopId = firstStop
        });

        // The second coordinator belongs to the same center, so only the creator rule can stop it.
        var intruderId = await CreateCoordinatorAsync("classification-intruder@local");
        await TestApp.AddAsync(new CoordinatorCenter
        {
            CoordinatorId = intruderId,
            DistributionCenterId = centerId
        });

        await Should.ThrowAsync<ForbiddenAccessException>(() => TestApp.SendAsync(
            new UpdateOrderClassificationCommand { Id = orderId, Priority = OrderPriority.Urgent }));

        var order = await TestApp.FindAsync<Order>(orderId);
        order!.Priority.ShouldBe(OrderPriority.Low);
    }

    [Test]
    public async Task AnOrderThatIsAlreadyInARouteCannotBeReclassified()
    {
        var coordinatorId = await CreateCoordinatorAsync("classification-in-route@local");
        var (centerId, stopId, _) = await SeedCenterAsync(coordinatorId);

        var order = MakeOrder(coordinatorId, centerId, stopId, OrderStatus.InRoute, "Pedido en ruta");
        await TestApp.AddAsync(order);

        await Should.ThrowAsync<ConflictException>(() => TestApp.SendAsync(
            new UpdateOrderClassificationCommand { Id = order.Id, Priority = OrderPriority.Urgent }));

        var stored = await TestApp.FindAsync<Order>(order.Id);
        stored!.Priority.ShouldBe(OrderPriority.Low);
    }

    [Test]
    public async Task ReclassifyingIntoTheStopOfAnIdenticalOrderIsRejected()
    {
        var coordinatorId = await CreateCoordinatorAsync("classification-duplicate@local");
        var (centerId, firstStop, secondStop) = await SeedCenterAsync(coordinatorId);

        // Same center, delivery type, description and entry day on different stops: the duplicate
        // index accepts them, so moving the first one to the second stop must be rejected.
        var moving = MakeOrder(coordinatorId, centerId, firstStop, OrderStatus.Pending, "Pedido repetido");
        await TestApp.AddAsync(moving);
        var occupying = MakeOrder(coordinatorId, centerId, secondStop, OrderStatus.Pending, "Pedido repetido");
        await TestApp.AddAsync(occupying);

        await Should.ThrowAsync<ConflictException>(() => TestApp.SendAsync(
            new UpdateOrderClassificationCommand { Id = moving.Id, StopId = secondStop }));

        var stored = await TestApp.FindAsync<Order>(moving.Id);
        stored!.StopId.ShouldBe(firstStop);
    }

    private static DateOnly Today => DateOnly.FromDateTime(DateTime.UtcNow);

    private static Task<string> CreateCoordinatorAsync(string email) =>
        CreateWithProfileAsync(email, Roles.LogisticsCoordinator, id => new LogisticsCoordinator
        {
            Id = id,
            Specialty = "Urbana"
        });

    private static async Task<string> CreateWithProfileAsync<TProfile>(string email, string role, Func<string, TProfile> profile)
        where TProfile : class
    {
        var id = await TestApp.RunAsUserAsync(email, Password, [role]);
        await TestApp.AddAsync(profile(id));
        return id;
    }

    /// <summary>Builds a center that covers one zone and has two stops, and authorizes its coordinator.</summary>
    private static async Task<(int CenterId, int FirstStop, int SecondStop)> SeedCenterAsync(string coordinatorId)
    {
        var zone = new Zone { Name = "Centro clasificación" };
        await TestApp.AddAsync(zone);

        var center = new DistributionCenter { Name = "Centro de clasificación", LogisticsProgram = "Urbano" };
        center.CoveredZones.Add(new CenterZone { ZoneId = zone.Id });
        center.AuthorizedCoordinators.Add(new CoordinatorCenter { CoordinatorId = coordinatorId });
        await TestApp.AddAsync(center);

        var firstStop = new Stop { Address = "Calle 1 #100", ZoneId = zone.Id };
        await TestApp.AddAsync(firstStop);
        var secondStop = new Stop { Address = "Calle 2 #200", ZoneId = zone.Id };
        await TestApp.AddAsync(secondStop);

        return (center.Id, firstStop.Id, secondStop.Id);
    }

    /// <summary>An order of the seeded center; the description and the stop make it unique.</summary>
    private static Order MakeOrder(
        string coordinatorId,
        int centerId,
        int stopId,
        OrderStatus status,
        string description) => new()
        {
            Description = description,
            DeliveryType = DeliveryType.Parcel,
            Priority = OrderPriority.Low,
            WeightKg = 1m,
            EntryDate = Today,
            DeadlineAt = DateTimeOffset.UtcNow.AddDays(1),
            EntryCoordinatorId = coordinatorId,
            DistributionCenterId = centerId,
            StopId = stopId,
            Status = status
        };
}
