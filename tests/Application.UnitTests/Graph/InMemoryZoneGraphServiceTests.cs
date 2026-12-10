using NUnit.Framework;
using Shouldly;
using Smart_Routes.Domain.Graph;
using Smart_Routes.Infrastructure.Graph;

namespace Smart_Routes.Application.UnitTests.Graph;

public class InMemoryZoneGraphServiceTests
{
    [Test]
    public async Task FindsTheShortestPathWithTheStoredConnections()
    {
        var service = new InMemoryZoneGraphService();
        await service.UpsertZoneAsync(1);
        await service.UpsertZoneAsync(3);
        await service.UpsertConnectionAsync(new ZoneConnection(1, 2, 100, 10));
        await service.UpsertConnectionAsync(new ZoneConnection(1, 3, 400, 40));
        await service.UpsertConnectionAsync(new ZoneConnection(2, 3, 100, 10));

        var path = await service.FindShortestPathAsync(1, 3);

        path.ShouldNotBeNull();
        path.ZoneIds.ShouldBe([1, 2, 3]);
        path.TotalWeight.ShouldBe(200);
    }

    [Test]
    public async Task RemovingAZoneMakesItsPathsUnreachable()
    {
        var service = new InMemoryZoneGraphService();
        await service.UpsertConnectionAsync(new ZoneConnection(1, 2, 100, 10));
        await service.UpsertConnectionAsync(new ZoneConnection(2, 3, 100, 10));

        await service.RemoveZoneAsync(2);

        (await service.FindShortestPathAsync(1, 3)).ShouldBeNull();
    }

    [Test]
    public async Task ReturnsAlternativesAvoidingExcludedZones()
    {
        var service = new InMemoryZoneGraphService();
        await service.UpsertConnectionAsync(new ZoneConnection(1, 2, 100, 10));
        await service.UpsertConnectionAsync(new ZoneConnection(2, 4, 100, 10));
        await service.UpsertConnectionAsync(new ZoneConnection(1, 3, 300, 30));
        await service.UpsertConnectionAsync(new ZoneConnection(3, 4, 100, 10));
        var exclusions = new ZoneGraphExclusions(new HashSet<int> { 2 }, new HashSet<ZoneConnectionKey>());

        var paths = await service.FindAlternativePathsAsync(1, 4, maxPaths: 2, exclusions: exclusions);

        paths.Select(path => path.ZoneIds).ShouldBe([new[] { 1, 3, 4 }]);
    }

    [Test]
    public async Task UsesTheDurationWhenAsked()
    {
        var service = new InMemoryZoneGraphService();
        await service.UpsertConnectionAsync(new ZoneConnection(1, 2, 1, 100));
        await service.UpsertConnectionAsync(new ZoneConnection(2, 3, 1, 1));
        await service.UpsertConnectionAsync(new ZoneConnection(1, 3, 100, 1));

        var byDistance = await service.FindShortestPathAsync(1, 3, GraphWeight.Distance);
        var byDuration = await service.FindShortestPathAsync(1, 3, GraphWeight.Duration);

        byDistance!.ZoneIds.ShouldBe([1, 2, 3]);
        byDuration!.ZoneIds.ShouldBe([1, 3]);
    }
}
