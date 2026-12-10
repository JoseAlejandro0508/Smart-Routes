using NUnit.Framework;
using Shouldly;
using Smart_Routes.Domain.Graph;

namespace Smart_Routes.Domain.UnitTests.Graph;

public class ShortestPathTests
{
    [Test]
    public void FindsTheCheapestPath()
    {
        var graph = BuildGraph((1, 2, 1, 1), (1, 3, 5, 5), (2, 3, 1, 1), (3, 4, 1, 1));

        var path = ShortestPath.Find(graph, 1, 4);

        path.ShouldNotBeNull();
        path.ZoneIds.ShouldBe([1, 2, 3, 4]);
        path.TotalWeight.ShouldBe(3, tolerance: 1e-9);
    }

    [Test]
    public void ReturnsNullWhenTheGoalIsUnreachable()
    {
        var graph = BuildGraph((1, 2, 1, 1));

        ShortestPath.Find(graph, 1, 3).ShouldBeNull();
    }

    [Test]
    public void AvoidsBlockedZones()
    {
        var graph = BuildGraph((1, 2, 1, 1), (1, 3, 5, 5), (2, 3, 1, 1), (3, 4, 1, 1));
        var exclusions = Excluding(blockedZones: [2]);

        var path = ShortestPath.Find(graph, 1, 4, exclusions: exclusions);

        path.ShouldNotBeNull();
        path.ZoneIds.ShouldBe([1, 3, 4]);
        path.TotalWeight.ShouldBe(6, tolerance: 1e-9);
    }

    [Test]
    public void AvoidsBlockedConnections()
    {
        var graph = BuildGraph((1, 2, 1, 1), (1, 3, 5, 5), (2, 3, 1, 1), (3, 4, 1, 1));
        var exclusions = Excluding(blockedConnections: [(1, 2)]);

        var path = ShortestPath.Find(graph, 1, 4, exclusions: exclusions);

        path.ShouldNotBeNull();
        path.ZoneIds.ShouldBe([1, 3, 4]);
    }

    [Test]
    public void ReturnsNullWhenTheStartOrTheGoalIsBlocked()
    {
        var graph = BuildGraph((1, 2, 1, 1));

        ShortestPath.Find(graph, 1, 2, exclusions: Excluding(blockedZones: [1])).ShouldBeNull();
        ShortestPath.Find(graph, 1, 2, exclusions: Excluding(blockedZones: [2])).ShouldBeNull();
    }

    [Test]
    public void UsesTheChosenMetric()
    {
        // Going through 2 is shorter in meters; going directly is faster in time.
        var graph = BuildGraph((1, 2, 1, 100), (2, 3, 1, 1), (1, 3, 100, 1));

        ShortestPath.Find(graph, 1, 3, GraphWeight.Distance)!.ZoneIds.ShouldBe([1, 2, 3]);
        ShortestPath.Find(graph, 1, 3, GraphWeight.Duration)!.ZoneIds.ShouldBe([1, 3]);
    }

    [Test]
    public void TheHeuristicDoesNotChangeTheResult()
    {
        var graph = BuildGraph((1, 2, 1, 1), (1, 3, 5, 5), (2, 3, 1, 1), (3, 4, 1, 1));

        // Admissible estimates: never above the real cost to the goal.
        static double Estimate(int zoneId) => zoneId switch { 2 => 1, 3 => 1, _ => 0 };

        var withoutHeuristic = ShortestPath.Find(graph, 1, 4);
        var withHeuristic = ShortestPath.Find(graph, 1, 4, heuristic: Estimate);

        withHeuristic.ShouldNotBeNull();
        withHeuristic.ZoneIds.ShouldBe(withoutHeuristic!.ZoneIds);
        withHeuristic.TotalWeight.ShouldBe(withoutHeuristic.TotalWeight);
    }

    [Test]
    public void StartEqualsGoalIsAZeroCostPath()
    {
        var graph = BuildGraph((1, 2, 1, 1));

        var path = ShortestPath.Find(graph, 1, 1);

        path.ShouldNotBeNull();
        path.ZoneIds.ShouldBe([1]);
        path.TotalWeight.ShouldBe(0);
    }

    internal static ZoneGraph BuildGraph(params (int From, int To, double Distance, double Duration)[] connections)
    {
        var graph = new ZoneGraph();
        foreach (var (from, to, distance, duration) in connections)
        {
            graph.UpsertConnection(new ZoneConnection(from, to, distance, duration));
        }

        return graph;
    }

    internal static ZoneGraphExclusions Excluding(
        IEnumerable<int>? blockedZones = null,
        IEnumerable<(int From, int To)>? blockedConnections = null) =>
        new(
            blockedZones?.ToHashSet() ?? [],
            blockedConnections?.Select(c => new ZoneConnectionKey(c.From, c.To)).ToHashSet() ?? []);
}
