using NUnit.Framework;
using Shouldly;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Domain.Operations;
using Smart_Routes.Domain.Routing;
using Smart_Routes.Infrastructure.Operations;

namespace Smart_Routes.Application.UnitTests.Operations;

public class InMemoryOperationalStateStoreTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 10, 8, 0, 0, TimeSpan.Zero);
    private static readonly GeoPoint Center = new(-82.38, 23.13);

    private InMemoryOperationalStateStore _store = null!;

    [SetUp]
    public void SetUp() => _store = new InMemoryOperationalStateStore();

    [Test]
    public async Task AvailabilityIsStoredAndRead()
    {
        var availability = new DeliveryAvailability("marco", true, Center, Now);

        await _store.SetAvailabilityAsync(availability);

        (await _store.GetAvailabilityAsync("marco")).ShouldBe(availability);
        (await _store.GetAvailabilityAsync("nadie")).ShouldBeNull();
    }

    [Test]
    public async Task NearbySearchFiltersUnavailableAndFarAwayAndOrdersByDistance()
    {
        await _store.SetAvailabilityAsync(new("near", true, Center, Now));
        await _store.SetAvailabilityAsync(new("mid", true, new GeoPoint(-82.39, 23.13), Now));
        await _store.SetAvailabilityAsync(new("far", true, new GeoPoint(-82.42, 23.13), Now));
        await _store.SetAvailabilityAsync(new("offline", false, Center, Now));
        await _store.SetAvailabilityAsync(new("no-location", true, null, Now));

        var result = await _store.FindAvailableNearAsync(Center, radiusMeters: 2_000);

        result.Select(availability => availability.DeliveryPersonId).ShouldBe(["near", "mid"]);
    }

    [Test]
    public async Task NearbySearchRespectsTheLimit()
    {
        await _store.SetAvailabilityAsync(new("a", true, Center, Now));
        await _store.SetAvailabilityAsync(new("b", true, new GeoPoint(-82.381, 23.13), Now));

        var result = await _store.FindAvailableNearAsync(Center, radiusMeters: 5_000, limit: 1);

        result.Count.ShouldBe(1);
        result[0].DeliveryPersonId.ShouldBe("a");
    }

    [Test]
    public async Task DistanceMeasuresTheDeliveryPersonToTheStop()
    {
        await _store.SetAvailabilityAsync(new("marco", true, Center, Now));
        await _store.SetStopStateAsync(new(7, 3, StopStatus.InProgress, [1, 2], new GeoPoint(-82.39, 23.13), Now));

        var meters = await _store.DistanceAsync("marco", 7);

        meters.ShouldNotBeNull();
        // 0.01 degrees of longitude at this latitude is roughly one kilometer.
        meters.Value.ShouldBe(1_020, tolerance: 100);
        (await _store.DistanceAsync("marco", 99)).ShouldBeNull();
        (await _store.DistanceAsync("nadie", 7)).ShouldBeNull();
    }

    [Test]
    public async Task StopStateIsStoredAndRead()
    {
        var stop = new StopOperationalState(7, 3, StopStatus.InProgress, [1, 2], Center, Now);

        await _store.SetStopStateAsync(stop);

        var stored = await _store.GetStopStateAsync(7);
        stored.ShouldNotBeNull();
        stored.RouteId.ShouldBe(3);
        stored.Status.ShouldBe(StopStatus.InProgress);
        stored.OrderIds.ShouldBe([1, 2]);
        (await _store.GetStopStateAsync(99)).ShouldBeNull();
    }

    [Test]
    public async Task ApplyWritesAvailabilityAndStopTogether()
    {
        var update = Update("op-1", available: false, StopStatus.InProgress);

        (await _store.ApplyAsync(update)).ShouldBeTrue();

        (await _store.GetAvailabilityAsync("marco"))!.IsAvailable.ShouldBeFalse();
        (await _store.GetStopStateAsync(7))!.Status.ShouldBe(StopStatus.InProgress);
    }

    [Test]
    public async Task RepeatedOperationIsIgnored()
    {
        (await _store.ApplyAsync(Update("op-1", available: false, StopStatus.InProgress))).ShouldBeTrue();

        // Same operation id with different values: it must not be applied again.
        (await _store.ApplyAsync(Update("op-1", available: true, StopStatus.Completed))).ShouldBeFalse();

        (await _store.GetAvailabilityAsync("marco"))!.IsAvailable.ShouldBeFalse();
        (await _store.GetStopStateAsync(7))!.Status.ShouldBe(StopStatus.InProgress);
    }

    [Test]
    public async Task ConcurrentOperationsWithTheSameIdApplyOnlyOnce()
    {
        var update = Update("op-1", available: false, StopStatus.InProgress);

        var results = await Task.WhenAll(
            Enumerable.Range(0, 20).Select(_ => Task.Run(() => _store.ApplyAsync(update))));

        results.Count(applied => applied).ShouldBe(1);
    }

    [Test]
    public async Task ConcurrentDistinctOperationsLeaveAConsistentState()
    {
        var updates = Enumerable.Range(0, 50)
            .Select(i => Update($"op-{i}", available: i % 2 == 0, StopStatus.InProgress))
            .ToList();

        var results = await Task.WhenAll(updates.Select(update => Task.Run(() => _store.ApplyAsync(update))));

        results.ShouldAllBe(applied => applied);
        // Availability and stop come from the same compound update, never mixed.
        var availability = (await _store.GetAvailabilityAsync("marco"))!;
        var stop = (await _store.GetStopStateAsync(7))!;
        availability.IsAvailable.ShouldBe(stop.RouteId % 2 == 0);
    }

    [Test]
    public async Task ApplyWithoutStopOnlyChangesTheAvailability()
    {
        var update = new OperationalUpdate(
            "op-1",
            new DeliveryAvailability("marco", false, Center, Now),
            Stop: null);

        (await _store.ApplyAsync(update)).ShouldBeTrue();

        (await _store.GetAvailabilityAsync("marco"))!.IsAvailable.ShouldBeFalse();
        (await _store.GetStopStateAsync(0)).ShouldBeNull();
    }

    private static OperationalUpdate Update(string operationId, bool available, StopStatus status) =>
        new(
            operationId,
            new DeliveryAvailability("marco", available, Center, Now),
            new StopOperationalState(7, available ? 2 : 3, status, [1, 2], Center, Now));
}
