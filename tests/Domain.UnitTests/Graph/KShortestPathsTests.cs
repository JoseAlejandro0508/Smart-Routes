using NUnit.Framework;
using Shouldly;
using Smart_Routes.Domain.Graph;
using static Smart_Routes.Domain.UnitTests.Graph.ShortestPathTests;

namespace Smart_Routes.Domain.UnitTests.Graph;

public class KShortestPathsTests
{
    // From 1 to 4: 1-3-4 (2), 1-2-3-4 (3), 1-2-4 (4) and the direct 1-4 (10).
    private static ZoneGraph SampleGraph() =>
        BuildGraph((1, 2, 1, 1), (1, 3, 1, 1), (2, 3, 1, 1), (2, 4, 3, 3), (3, 4, 1, 1), (1, 4, 10, 10));

    [Test]
    public void ReturnsTheKCheapestPathsOrderedByCost()
    {
        var paths = KShortestPaths.Find(SampleGraph(), 1, 4, k: 3);

        paths.Select(path => path.ZoneIds).ShouldBe([
            new[] { 1, 3, 4 },
            new[] { 1, 2, 3, 4 },
            new[] { 1, 2, 4 }
        ]);
        paths.Select(path => path.TotalWeight).ShouldBe([2, 3, 4]);
    }

    [Test]
    public void OnePathIsTheShortest()
    {
        var paths = KShortestPaths.Find(SampleGraph(), 1, 4, k: 1);

        paths.Count.ShouldBe(1);
        paths[0].ZoneIds.ShouldBe(ShortestPath.Find(SampleGraph(), 1, 4)!.ZoneIds);
        paths[0].TotalWeight.ShouldBe(2);
    }

    [Test]
    public void ReturnsFewerPathsWhenThereAreNoMoreAlternatives()
    {
        var paths = KShortestPaths.Find(SampleGraph(), 1, 4, k: 10);

        paths.Count.ShouldBe(4);
        paths.Select(path => path.TotalWeight).ShouldBe([2, 3, 4, 10]);
    }

    [Test]
    public void PathsAreDistinctAndLoopless()
    {
        var paths = KShortestPaths.Find(SampleGraph(), 1, 4, k: 4);

        paths.Select(path => string.Join('>', path.ZoneIds)).Distinct().Count().ShouldBe(paths.Count);
        paths.ShouldAllBe(path => path.ZoneIds.Distinct().Count() == path.ZoneIds.Count);
    }

    [Test]
    public void AvoidsBlockedZones()
    {
        var paths = KShortestPaths.Find(SampleGraph(), 1, 4, k: 2, exclusions: Excluding(blockedZones: [3]));

        paths.Select(path => path.ZoneIds).ShouldBe([
            new[] { 1, 2, 4 },
            new[] { 1, 4 }
        ]);
    }

    [Test]
    public void AvoidsBlockedConnections()
    {
        var paths = KShortestPaths.Find(SampleGraph(), 1, 4, k: 2, exclusions: Excluding(blockedConnections: [(1, 3)]));

        paths.Select(path => path.ZoneIds).ShouldBe([
            new[] { 1, 2, 3, 4 },
            new[] { 1, 2, 4 }
        ]);
    }

    [Test]
    public void ReturnsEmptyWhenThereIsNoPath()
    {
        KShortestPaths.Find(BuildGraph((1, 2, 1, 1)), 1, 3, k: 3).ShouldBeEmpty();
        KShortestPaths.Find(SampleGraph(), 1, 4, k: 0).ShouldBeEmpty();
    }
}
