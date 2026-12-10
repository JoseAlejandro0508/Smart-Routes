using Moq;
using NUnit.Framework;
using Shouldly;
using Smart_Routes.Application.Common.Exceptions;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Deliveries.Commands.UpdateDeliveryPersonAvailability;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Domain.Operations;
using Smart_Routes.Infrastructure.Data;
using static Smart_Routes.Application.UnitTests.Deliveries.DeliveryTestData;

namespace Smart_Routes.Application.UnitTests.Deliveries;

/// <summary>
/// The delivery person's availability report (issue #19): a compound operational update is queued
/// in the outbox, with the stop only when it is reported.
/// </summary>
public class UpdateDeliveryPersonAvailabilityCommandHandlerTests
{
    private ApplicationDbContext _context = null!;
    private readonly Mock<IOutboxWriter> _outbox = new();
    private OperationalUpdate? _queued;

    [SetUp]
    public void SetUp()
    {
        _context = CreateContext();
        _queued = null;
        // NUnit reuses the fixture instance, so the mock keeps the invocations of previous tests.
        _outbox.Invocations.Clear();
        _outbox
            .Setup(o => o.EnqueueOperationalUpdate(It.IsAny<OperationalUpdate>()))
            .Callback<OperationalUpdate>(update => _queued = update);
    }

    [TearDown]
    public void TearDown() => _context.Dispose();

    [Test]
    public async Task ReportingAvailabilityWithoutStopQueuesOnlyTheAvailability()
    {
        await Handler().Handle(
            new UpdateDeliveryPersonAvailabilityCommand { IsAvailable = true, Longitude = -82.36, Latitude = 23.13 },
            default);

        _queued.ShouldNotBeNull();
        _queued.Availability.DeliveryPersonId.ShouldBe(Marco);
        _queued.Availability.IsAvailable.ShouldBeTrue();
        _queued.Availability.Location.HasValue.ShouldBeTrue();
        _queued.Stop.ShouldBeNull();
    }

    [Test]
    public async Task ReportingTheStopNeedsItsRouteAndStatus()
    {
        await Should.ThrowAsync<ValidationException>(
            () => Handler().Handle(new UpdateDeliveryPersonAvailabilityCommand { StopId = 7 }, default));

        _outbox.Verify(o => o.EnqueueOperationalUpdate(It.IsAny<OperationalUpdate>()), Times.Never);
    }

    [Test]
    public async Task TheStopTravelsWithTheUpdateWhenReported()
    {
        await Handler().Handle(
            new UpdateDeliveryPersonAvailabilityCommand
            {
                IsAvailable = false,
                StopId = 7,
                RouteId = 2,
                StopStatus = StopStatus.InProgress
            },
            default);

        _queued.ShouldNotBeNull();
        _queued.Stop.ShouldNotBeNull();
        _queued.Stop.StopId.ShouldBe(7);
        _queued.Stop.RouteId.ShouldBe(2);
        _queued.Stop.Status.ShouldBe(StopStatus.InProgress);
    }

    [Test]
    public async Task WithoutAnAuthenticatedUserItIsForbidden()
    {
        var anonymous = new Mock<IUser>();
        anonymous.SetupGet(user => user.Id).Returns((string?)null);

        await Should.ThrowAsync<ForbiddenAccessException>(
            () => Handler(anonymous.Object).Handle(new UpdateDeliveryPersonAvailabilityCommand(), default));
    }

    private UpdateDeliveryPersonAvailabilityCommandHandler Handler(IUser? user = null)
    {
        var clock = new Mock<TimeProvider>();
        clock.Setup(c => c.GetUtcNow()).Returns(Now);

        return new UpdateDeliveryPersonAvailabilityCommandHandler(
            _context,
            user ?? UserWith(Marco, Roles.DeliveryPerson),
            _outbox.Object,
            clock.Object);
    }
}
