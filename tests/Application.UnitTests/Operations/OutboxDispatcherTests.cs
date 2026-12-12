using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using NUnit.Framework;
using Shouldly;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Domain.Operations;
using Smart_Routes.Domain.Routing;
using Smart_Routes.Infrastructure.Data;
using Smart_Routes.Infrastructure.Operations;
using Smart_Routes.Infrastructure.Outbox;

namespace Smart_Routes.Application.UnitTests.Operations;

public class OutboxDispatcherTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 10, 8, 0, 0, TimeSpan.Zero);
    private static readonly GeoPoint Center = new(-82.38, 23.13);

    private ApplicationDbContext _context = null!;
    private InMemoryOperationalStateStore _store = null!;
    private OutboxOptions _options = null!;
    private OutboxWriter _writer = null!;

    [SetUp]
    public void SetUp()
    {
        _context = new ApplicationDbContext(new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options);
        _store = new InMemoryOperationalStateStore();
        _options = new OutboxOptions { BatchSize = 10, MaxAttempts = 2 };
        _writer = new OutboxWriter(_context, TimeProvider.System);
    }

    [TearDown]
    public void TearDown() => _context.Dispose();

    [Test]
    public async Task StopStateMessageIsAppliedAndMarkedAsProcessed()
    {
        var stop = new StopOperationalState(7, 3, StopStatus.InProgress, [1, 2], Center, Now);
        _writer.EnqueueStopState(stop);
        await _context.SaveChangesAsync();

        var processed = await Dispatcher().ProcessPendingAsync(CancellationToken.None);

        processed.ShouldBe(1);
        AssertSameState(await _store.GetStopStateAsync(7), stop);
        (await _context.OutboxMessages.SingleAsync()).ProcessedOn.ShouldNotBeNull();
    }

    [Test]
    public async Task CompoundMessageAppliesAvailabilityAndStopTogether()
    {
        _writer.EnqueueOperationalUpdate(new OperationalUpdate(
            "ignored",
            new DeliveryAvailability("marco", true, Center, Now),
            new StopOperationalState(7, 3, StopStatus.Completed, [1], Center, Now)));
        await _context.SaveChangesAsync();

        await Dispatcher().ProcessPendingAsync(CancellationToken.None);

        (await _store.GetAvailabilityAsync("marco"))!.IsAvailable.ShouldBeTrue();
        (await _store.GetStopStateAsync(7))!.Status.ShouldBe(StopStatus.Completed);
    }

    [Test]
    public async Task ReprocessingTheSameMessageLeavesTheSameState()
    {
        var stop = new StopOperationalState(7, 3, StopStatus.InProgress, [1], Center, Now);
        _writer.EnqueueStopState(stop);
        await _context.SaveChangesAsync();
        await Dispatcher().ProcessPendingAsync(CancellationToken.None);

        // Simulate a retry after a worker crashed before marking the row: the payload is applied again.
        var message = await _context.OutboxMessages.SingleAsync();
        message.ProcessedOn = null;
        await _context.SaveChangesAsync();
        await Dispatcher().ProcessPendingAsync(CancellationToken.None);

        AssertSameState(await _store.GetStopStateAsync(7), stop);
    }

    private static void AssertSameState(StopOperationalState? actual, StopOperationalState expected)
    {
        actual.ShouldNotBeNull();
        actual.StopId.ShouldBe(expected.StopId);
        actual.RouteId.ShouldBe(expected.RouteId);
        actual.Status.ShouldBe(expected.Status);
        actual.OrderIds.ShouldBe(expected.OrderIds);
        actual.Location.ShouldBe(expected.Location);
        actual.UpdatedAt.ShouldBe(expected.UpdatedAt);
    }

    [Test]
    public async Task UnknownMessageIsAbandonedAfterTheMaximumAttempts()
    {
        _context.OutboxMessages.Add(new()
        {
            Type = "unknown",
            Content = "{}",
            OccurredOn = Now
        });
        await _context.SaveChangesAsync();

        await Dispatcher().ProcessPendingAsync(CancellationToken.None);

        var message = await _context.OutboxMessages.SingleAsync();
        message.Attempts.ShouldBe(1);
        message.ProcessedOn.ShouldBeNull();

        await Dispatcher().ProcessPendingAsync(CancellationToken.None);

        message = await _context.OutboxMessages.SingleAsync();
        message.Attempts.ShouldBe(2);
        message.ProcessedOn.ShouldNotBeNull();
        message.Error.ShouldNotBeNull();
    }

    private OutboxDispatcher Dispatcher() =>
        new(_context, _store, _options, TimeProvider.System, NullLogger<OutboxDispatcher>.Instance);
}
