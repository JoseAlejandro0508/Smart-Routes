using Ardalis.GuardClauses;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Moq;
using NUnit.Framework;
using Shouldly;
using Smart_Routes.Application.Common.Exceptions;
using Smart_Routes.Application.Common.Outbox;
using Smart_Routes.Application.Deliveries;
using Smart_Routes.Application.Deliveries.Commands.RecordDelivery;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Domain.Operations;
using Smart_Routes.Infrastructure.Data;
using Smart_Routes.Infrastructure.Outbox;
using static Smart_Routes.Application.UnitTests.Deliveries.DeliveryTestData;

namespace Smart_Routes.Application.UnitTests.Deliveries;

public class RecordDeliveryCommandHandlerTests
{
    private ApplicationDbContext _context = null!;

    [SetUp]
    public void SetUp() => _context = CreateContext();

    [TearDown]
    public void TearDown() => _context.Dispose();

    [Test]
    public async Task SuccessfulDeliveryIsSavedAndTheOrderIsDelivered()
    {
        var result = await Send(Command());

        result.Result.ShouldBe("Successful");
        result.DeliveredAt.ShouldBe(Now);
        result.OnTime.ShouldBe(true);
        (await OrderStatusOf(FirstOrder)).ShouldBe(OrderStatus.Delivered);
        (await _context.DeliveryRecords.CountAsync()).ShouldBe(1);
    }

    [Test]
    public async Task DeliveryQueuesTheStopStateInTheOutbox()
    {
        await Send(Command());

        var message = await _context.OutboxMessages.AsNoTracking().SingleAsync();
        message.Type.ShouldBe(OutboxMessageTypes.StopState);
        message.ProcessedOn.ShouldBeNull();

        var stop = JsonSerializer.Deserialize<StopOperationalState>(
            message.Content,
            new JsonSerializerOptions(JsonSerializerDefaults.Web));

        stop.ShouldNotBeNull();
        stop.StopId.ShouldBe(1);
        stop.RouteId.ShouldBe(MarcoRoute);
        stop.OrderIds.ShouldBe([FirstOrder]);
        stop.Status.ShouldBe(StopStatus.Completed);
    }

    [Test]
    public async Task FailedDeliveryKeepsTheOrderInRoute()
    {
        var result = await Send(Command() with { Result = DeliveryResult.Failed, Observations = " No estaba " });

        result.Observations.ShouldBe("No estaba");
        result.OnTime.ShouldBe(false);
        (await OrderStatusOf(FirstOrder)).ShouldBe(OrderStatus.InRoute);
    }

    [Test]
    public async Task DeliveryAfterTheDeadlineIsNotOnTime()
    {
        var result = await Send(Command(), now: Now.AddHours(3));

        result.OnTime.ShouldBe(false);
    }

    [Test]
    public async Task SecondRecordOfTheSameOrderIsAConflict()
    {
        await Send(Command());
        _context.ChangeTracker.Clear();

        await Should.ThrowAsync<ConflictException>(() => Send(Command()));
    }

    [Test]
    public async Task RouteOfAnotherDeliveryPersonIsForbidden()
    {
        await Should.ThrowAsync<ForbiddenAccessException>(() => Send(Command() with { RouteId = LuisRoute, OrderId = LuisOrder }));
    }

    [Test]
    public async Task UnknownRouteOrOrderOutsideTheRouteIsNotFound()
    {
        await Should.ThrowAsync<NotFoundException>(() => Send(Command() with { RouteId = 99 }));
        await Should.ThrowAsync<NotFoundException>(() => Send(Command() with { OrderId = LuisOrder }));
    }

    [Test]
    public async Task RouteWithARevokedApprovalIsRejected()
    {
        AddReview(_context, MarcoRoute, ReviewDecision.Rejected, Now.AddHours(-1));

        await Should.ThrowAsync<ValidationException>(() => Send(Command()));
    }

    [Test]
    public async Task DatesBeforeTheApprovalOrInTheFutureAreRejected()
    {
        await Should.ThrowAsync<ValidationException>(() => Send(Command() with { DeliveredAt = Now.AddHours(-5) }));
        await Should.ThrowAsync<ValidationException>(() => Send(Command() with { DeliveredAt = Now.AddHours(1) }));
    }

    [Test]
    public async Task OrderWithAReschedulingRequestCanOnlyFail()
    {
        AddRescheduling(_context, ReschedulingStatus.Pending, Now.AddHours(-1));
        var attempt = Command() with { DeliveredAt = Now.AddHours(-2) };

        await Should.ThrowAsync<ValidationException>(() => Send(attempt));
        await Send(attempt with { Result = DeliveryResult.Failed, Observations = "Calle cerrada" });
    }

    [Test]
    public async Task FailedAttemptCannotBeLaterThanTheReschedulingRequest()
    {
        AddRescheduling(_context, ReschedulingStatus.Pending, Now.AddHours(-1));

        await Should.ThrowAsync<ValidationException>(() =>
            Send(Command() with { Result = DeliveryResult.Failed, Observations = "Calle cerrada" }));
    }

    [Test]
    public async Task OrderWithAResolvedReschedulingIsNoLongerDeliveredInTheRoute()
    {
        AddRescheduling(_context, ReschedulingStatus.Resolved, Now.AddHours(-1));

        await Should.ThrowAsync<ValidationException>(() =>
            Send(Command() with { Result = DeliveryResult.Failed, Observations = "Calle cerrada", DeliveredAt = Now.AddHours(-2) }));
    }

    [Test]
    public void ValidatorRequiresTheReasonOnlyWhenTheDeliveryFails()
    {
        var validator = new RecordDeliveryCommandValidator();

        validator.Validate(Command()).IsValid.ShouldBeTrue();
        validator.Validate(Command() with { Result = DeliveryResult.Failed, Observations = "  " }).IsValid.ShouldBeFalse();
        validator.Validate(Command() with { Result = DeliveryResult.Failed, Observations = "No estaba" }).IsValid.ShouldBeTrue();
        validator.Validate(Command() with { Result = (DeliveryResult)9 }).IsValid.ShouldBeFalse();
    }

    private static RecordDeliveryCommand Command() =>
        new() { RouteId = MarcoRoute, OrderId = FirstOrder, Result = DeliveryResult.Successful };

    private Task<AssignedStopDto> Send(RecordDeliveryCommand command, DateTimeOffset? now = null)
    {
        var clock = new Mock<TimeProvider>();
        clock.Setup(c => c.GetUtcNow()).Returns(now ?? Now);

        return new RecordDeliveryCommandHandler(_context, UserWith(Marco, Roles.DeliveryPerson), new OutboxWriter(_context, clock.Object), clock.Object)
            .Handle(command, CancellationToken.None);
    }

    private Task<OrderStatus> OrderStatusOf(int orderId) =>
        _context.Orders.AsNoTracking().Where(o => o.Id == orderId).Select(o => o.Status).SingleAsync();
}
