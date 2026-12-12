using Ardalis.GuardClauses;
using Smart_Routes.Application.Common.Exceptions;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Orders.Commands.UpdateOrderClassification;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;
using Moq;
using NUnit.Framework;
using Shouldly;

namespace Smart_Routes.Application.UnitTests.Orders;

/// <summary>
/// RF-07: the coordinator who entered an order reclassifies its priority, delivery type and
/// destination stop. The zone is never stored on the order: it comes from the destination stop.
/// </summary>
public class UpdateOrderClassificationCommandHandlerTests
{
    private const int OrderId = 7;
    private const int CenterId = 3;
    private const int StopId = 12;
    private const int ZoneId = 4;
    private const string Coordinator = "coordinator-1";
    private static readonly DateOnly EntryDate = new(2026, 10, 27);

    private Mock<IOrderRepository> _repository = null!;
    private Mock<IUser> _user = null!;
    private UpdateOrderClassificationCommandHandler _handler = null!;

    [SetUp]
    public void SetUp()
    {
        _repository = new Mock<IOrderRepository>();
        _user = new Mock<IUser>();
        _user.SetupGet(user => user.Id).Returns(Coordinator);
        _handler = new UpdateOrderClassificationCommandHandler(_repository.Object, _user.Object);
    }

    [Test]
    public async Task HandleChangesPriorityAndDeliveryTypeOfAPendingOrder()
    {
        var order = OrderWith();
        _repository.Setup(repository => repository.GetByIdAsync(OrderId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(order);
        _repository.Setup(repository => repository.ExistsOutsideOrderAsync(
                OrderId, CenterId, StopId, DeliveryType.Perishable, "Package 42", EntryDate, It.IsAny<CancellationToken>()))
            .ReturnsAsync(false);
        _repository.Setup(repository => repository.SaveChangesAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(1);

        var command = new UpdateOrderClassificationCommand
        {
            Id = OrderId,
            Priority = OrderPriority.Urgent,
            DeliveryType = DeliveryType.Perishable
        };

        var id = await _handler.Handle(command, CancellationToken.None);

        id.ShouldBe(OrderId);
        order.Priority.ShouldBe(OrderPriority.Urgent);
        order.DeliveryType.ShouldBe(DeliveryType.Perishable);
        order.StopId.ShouldBe(StopId);
        order.Description.ShouldBe("Package 42");
        order.Status.ShouldBe(OrderStatus.Pending);
        _repository.Verify(repository => repository.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once);
    }

    [Test]
    public async Task HandleChangesTheDestinationStopAndKeepsTheZoneInSync()
    {
        var order = OrderWith();
        var stop = new Stop { Id = 20, ZoneId = 5, Address = "New address" };
        _repository.Setup(repository => repository.GetByIdAsync(OrderId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(order);
        _repository.Setup(repository => repository.GetStopByIdAsync(20, It.IsAny<CancellationToken>()))
            .ReturnsAsync(stop);
        _repository.Setup(repository => repository.DoesCenterCoverZoneAsync(CenterId, 5, It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);
        _repository.Setup(repository => repository.ExistsOutsideOrderAsync(
                OrderId, CenterId, 20, DeliveryType.Parcel, "Package 42", EntryDate, It.IsAny<CancellationToken>()))
            .ReturnsAsync(false);
        _repository.Setup(repository => repository.SaveChangesAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(1);

        await _handler.Handle(
            new UpdateOrderClassificationCommand { Id = OrderId, StopId = 20 },
            CancellationToken.None);

        order.StopId.ShouldBe(20);
        order.Stop.ShouldBeSameAs(stop);
        order.Stop.ZoneId.ShouldBe(5);
    }

    [Test]
    public async Task HandleRejectsAnotherCoordinatorEvenOfTheSameCenter()
    {
        var order = OrderWith();
        order.EntryCoordinatorId = "coordinator-2";
        _repository.Setup(repository => repository.GetByIdAsync(OrderId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(order);

        await Should.ThrowAsync<ForbiddenAccessException>(() =>
            _handler.Handle(
                new UpdateOrderClassificationCommand { Id = OrderId, Priority = OrderPriority.Urgent },
                CancellationToken.None));

        _repository.Verify(repository => repository.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never);
    }

    [Test]
    public async Task HandleRejectsAnOrderThatIsNoLongerPending()
    {
        var order = OrderWith(OrderStatus.InRoute);
        _repository.Setup(repository => repository.GetByIdAsync(OrderId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(order);

        await Should.ThrowAsync<ConflictException>(() =>
            _handler.Handle(
                new UpdateOrderClassificationCommand { Id = OrderId, Priority = OrderPriority.Urgent },
                CancellationToken.None));

        order.Priority.ShouldBe(OrderPriority.Low);
        _repository.Verify(repository => repository.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never);
    }

    [Test]
    public async Task HandleRejectsAnUnknownOrder()
    {
        _repository.Setup(repository => repository.GetByIdAsync(OrderId, It.IsAny<CancellationToken>()))
            .ReturnsAsync((Order?)null);

        await Should.ThrowAsync<NotFoundException>(() =>
            _handler.Handle(
                new UpdateOrderClassificationCommand { Id = OrderId, Priority = OrderPriority.Urgent },
                CancellationToken.None));
    }

    [Test]
    public async Task HandleRejectsAZoneOutsideTheCenterCoverage()
    {
        var order = OrderWith();
        _repository.Setup(repository => repository.GetByIdAsync(OrderId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(order);
        _repository.Setup(repository => repository.GetStopByIdAsync(StopId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Stop { Id = StopId, ZoneId = 9, Address = "Outside" });
        _repository.Setup(repository => repository.DoesCenterCoverZoneAsync(CenterId, 9, It.IsAny<CancellationToken>()))
            .ReturnsAsync(false);

        await Should.ThrowAsync<Smart_Routes.Application.Common.Exceptions.ValidationException>(() =>
            _handler.Handle(
                new UpdateOrderClassificationCommand { Id = OrderId, StopId = StopId },
                CancellationToken.None));

        order.StopId.ShouldBe(StopId);
        _repository.Verify(repository => repository.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never);
    }

    [Test]
    public async Task HandleRejectsAClassificationThatDuplicatesAnotherOrder()
    {
        var order = OrderWith();
        _repository.Setup(repository => repository.GetByIdAsync(OrderId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(order);
        _repository.Setup(repository => repository.ExistsOutsideOrderAsync(
                OrderId, CenterId, StopId, DeliveryType.Documents, "Package 42", EntryDate, It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);

        await Should.ThrowAsync<ConflictException>(() =>
            _handler.Handle(
                new UpdateOrderClassificationCommand { Id = OrderId, DeliveryType = DeliveryType.Documents },
                CancellationToken.None));

        order.DeliveryType.ShouldBe(DeliveryType.Parcel);
        _repository.Verify(repository => repository.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never);
    }

    [Test]
    public async Task HandleReusesAStopFoundByAddressAndZone()
    {
        var order = OrderWith();
        var stop = new Stop { Id = 20, ZoneId = 5, Address = "New address" };
        _repository.Setup(repository => repository.GetByIdAsync(OrderId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(order);
        _repository.Setup(repository => repository.DoesCenterCoverZoneAsync(CenterId, 5, It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);
        _repository.Setup(repository => repository.GetStopByAddressAndZoneAsync(
                "New address", 5, It.IsAny<CancellationToken>()))
            .ReturnsAsync(stop);
        _repository.Setup(repository => repository.ExistsOutsideOrderAsync(
                OrderId, CenterId, 20, DeliveryType.Parcel, "Package 42", EntryDate, It.IsAny<CancellationToken>()))
            .ReturnsAsync(false);
        _repository.Setup(repository => repository.SaveChangesAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(1);

        await _handler.Handle(
            new UpdateOrderClassificationCommand
            {
                Id = OrderId,
                Stop = new UpdateOrderClassificationStop(" New address ", 5)
            },
            CancellationToken.None);

        order.StopId.ShouldBe(20);
        order.Stop.ShouldBeSameAs(stop);
    }

    [Test]
    public async Task HandleRegistersTheStopWhenAddressAndZoneAreNew()
    {
        var order = OrderWith();
        _repository.Setup(repository => repository.GetByIdAsync(OrderId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(order);
        _repository.Setup(repository => repository.DoesCenterCoverZoneAsync(CenterId, 5, It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);
        _repository.Setup(repository => repository.GetStopByAddressAndZoneAsync(
                "12 Main Street", 5, It.IsAny<CancellationToken>()))
            .ReturnsAsync((Stop?)null);
        _repository.Setup(repository => repository.ExistsOutsideOrderAsync(
                OrderId, CenterId, 0, DeliveryType.Parcel, "Package 42", EntryDate, It.IsAny<CancellationToken>()))
            .ReturnsAsync(false);
        _repository.Setup(repository => repository.SaveChangesAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(1);

        await _handler.Handle(
            new UpdateOrderClassificationCommand
            {
                Id = OrderId,
                Stop = new UpdateOrderClassificationStop("12 Main Street", 5)
            },
            CancellationToken.None);

        order.Stop.Address.ShouldBe("12 Main Street");
        order.Stop.ZoneId.ShouldBe(5);
    }

    private static Order OrderWith(OrderStatus status = OrderStatus.Pending) => new()
    {
        Id = OrderId,
        Description = "Package 42",
        DeliveryType = DeliveryType.Parcel,
        Priority = OrderPriority.Low,
        WeightKg = 2.5m,
        EntryDate = EntryDate,
        DeadlineAt = new DateTimeOffset(2026, 10, 28, 12, 0, 0, TimeSpan.Zero),
        Status = status,
        EntryCoordinatorId = Coordinator,
        DistributionCenterId = CenterId,
        StopId = StopId,
        Stop = new Stop { Id = StopId, ZoneId = ZoneId, Address = "Package stop" }
    };
}
