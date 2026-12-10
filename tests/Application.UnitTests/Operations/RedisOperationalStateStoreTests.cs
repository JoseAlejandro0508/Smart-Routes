using NUnit.Framework;
using Shouldly;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Domain.Operations;
using Smart_Routes.Domain.Routing;
using Smart_Routes.Infrastructure.Operations;
using StackExchange.Redis;

namespace Smart_Routes.Application.UnitTests.Operations;

/// <summary>
/// Tests of the Redis adapter against a real server. They are skipped unless REDIS_CONNECTION is
/// set (for example <c>REDIS_CONNECTION=localhost:6379</c> with <c>docker run -p 6379:6379 redis</c>).
/// </summary>
public class RedisOperationalStateStoreTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 10, 8, 0, 0, TimeSpan.Zero);
    private static readonly GeoPoint Center = new(-82.38, 23.13);

    private IConnectionMultiplexer _multiplexer = null!;
    private RedisOperationalStateStore _store = null!;
    private string _prefix = null!;

    [SetUp]
    public async Task SetUp()
    {
        var connection = Environment.GetEnvironmentVariable("REDIS_CONNECTION");
        if (string.IsNullOrWhiteSpace(connection))
        {
            Assert.Ignore("Set REDIS_CONNECTION to run the Redis tests.");
        }

        var options = ConfigurationOptions.Parse(connection);
        options.AllowAdmin = true; // SCRIPT FLUSH, used to test the NOSCRIPT reload.
        _multiplexer = await ConnectionMultiplexer.ConnectAsync(options);
        _prefix = $"smart-routes-tests:{Guid.NewGuid():N}";
        _store = new RedisOperationalStateStore(_multiplexer, new RedisOperationalStateOptions { KeyPrefix = _prefix });
    }

    [TearDown]
    public async Task TearDown()
    {
        if (_multiplexer is null)
        {
            return;
        }

        var database = _multiplexer.GetDatabase();
        var server = _multiplexer.GetServers()[0];
        await foreach (var key in server.KeysAsync(pattern: _prefix + "*"))
        {
            await database.KeyDeleteAsync(key);
        }

        await _multiplexer.DisposeAsync();
    }

    [Test]
    public async Task AvailabilityIsStoredAndRead()
    {
        var availability = new DeliveryAvailability("marco", true, Center, Now);

        await _store.SetAvailabilityAsync(availability);

        var stored = await _store.GetAvailabilityAsync("marco");
        stored.ShouldNotBeNull();
        stored.DeliveryPersonId.ShouldBe("marco");
        stored.IsAvailable.ShouldBeTrue();
        stored.Location.ShouldBe(Center);
        stored.UpdatedAt.ShouldBe(Now);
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
        // Redis geohashes have a small error, so the tolerance is wider than in the in-memory test.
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
    public async Task ApplyWritesBothAndRepeatedOperationIsIgnored()
    {
        (await _store.ApplyAsync(Update("op-1", available: false, StopStatus.InProgress))).ShouldBeTrue();

        (await _store.GetAvailabilityAsync("marco"))!.IsAvailable.ShouldBeFalse();
        (await _store.GetStopStateAsync(7))!.Status.ShouldBe(StopStatus.InProgress);

        // Same operation id with different values: the Lua script must not apply it again.
        (await _store.ApplyAsync(Update("op-1", available: true, StopStatus.Completed))).ShouldBeFalse();

        (await _store.GetAvailabilityAsync("marco"))!.IsAvailable.ShouldBeFalse();
        (await _store.GetStopStateAsync(7))!.Status.ShouldBe(StopStatus.InProgress);
    }

    [Test]
    public async Task ScriptsAreReloadedAfterRedisForgetsThem()
    {
        (await _store.ApplyAsync(Update("op-1", available: false, StopStatus.InProgress))).ShouldBeTrue();

        // Same as a Redis restart: the next EVALSHA answers NOSCRIPT and the adapter reloads the script.
        await _multiplexer.GetServers()[0].ScriptFlushAsync();

        (await _store.ApplyAsync(Update("op-2", available: true, StopStatus.Completed))).ShouldBeTrue();

        (await _store.GetAvailabilityAsync("marco"))!.IsAvailable.ShouldBeTrue();
        (await _store.GetStopStateAsync(7))!.Status.ShouldBe(StopStatus.Completed);
    }

    private static OperationalUpdate Update(string operationId, bool available, StopStatus status) =>
        new(
            operationId,
            new DeliveryAvailability("marco", available, Center, Now),
            new StopOperationalState(7, available ? 2 : 3, status, [1, 2], Center, Now));
}
