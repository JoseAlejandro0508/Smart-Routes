namespace Smart_Routes.Domain.Graph;

/// <summary>
/// Yen's algorithm: the k cheapest loopless paths between two zones, using A* for each spur path.
/// </summary>
public static class KShortestPaths
{
    /// <summary>
    /// Up to <paramref name="k"/> cheapest paths between two zones, ordered by cost, avoiding the
    /// blocked zones and connections.
    /// </summary>
    /// <param name="graph">Zone network.</param>
    /// <param name="startZoneId">Origin zone.</param>
    /// <param name="goalZoneId">Destination zone.</param>
    /// <param name="k">Maximum number of paths to return.</param>
    /// <param name="weight">Metric used as the edge weight.</param>
    /// <param name="exclusions">Temporarily blocked zones and connections.</param>
    /// <param name="heuristic">Admissible heuristic for the A* spur searches; zero when omitted.</param>
    /// <returns>The paths found (fewer than k when the network has no more alternatives).</returns>
    public static IReadOnlyList<ZonePath> Find(
        ZoneGraph graph,
        int startZoneId,
        int goalZoneId,
        int k,
        GraphWeight weight = GraphWeight.Distance,
        ZoneGraphExclusions? exclusions = null,
        Func<int, double>? heuristic = null)
    {
        if (k <= 0)
        {
            return [];
        }

        var blocked = exclusions ?? ZoneGraphExclusions.None;
        var shortest = ShortestPath.Find(graph, startZoneId, goalZoneId, weight, blocked, heuristic);
        if (shortest is null)
        {
            return [];
        }

        var paths = new List<ZonePath> { shortest };
        var seen = new HashSet<string> { Signature(shortest) };
        var candidates = new PriorityQueue<ZonePath, double>();

        while (paths.Count < k)
        {
            var previous = paths[^1];

            // Deviate at each node of the last accepted path to build new candidates.
            for (var spurIndex = 0; spurIndex < previous.ZoneIds.Count - 1; spurIndex++)
            {
                var rootPath = previous.ZoneIds.Take(spurIndex + 1).ToList();

                var blockedConnections = new HashSet<ZoneConnectionKey>(blocked.BlockedConnections);
                foreach (var path in paths)
                {
                    if (path.ZoneIds.Count > spurIndex + 1 &&
                        path.ZoneIds.Take(spurIndex + 1).SequenceEqual(rootPath))
                    {
                        blockedConnections.Add(new ZoneConnectionKey(path.ZoneIds[spurIndex], path.ZoneIds[spurIndex + 1]));
                    }
                }

                // The spur path cannot reuse the nodes of the root (paths are loopless).
                var blockedZones = new HashSet<int>(blocked.BlockedZoneIds);
                foreach (var zoneId in rootPath.Take(rootPath.Count - 1))
                {
                    blockedZones.Add(zoneId);
                }

                var spur = ShortestPath.Find(
                    graph,
                    rootPath[^1],
                    goalZoneId,
                    weight,
                    new ZoneGraphExclusions(blockedZones, blockedConnections),
                    heuristic);

                if (spur is null)
                {
                    continue;
                }

                var zoneIds = rootPath.Take(rootPath.Count - 1).Concat(spur.ZoneIds).ToList();
                var candidate = new ZonePath(zoneIds, Cost(graph, zoneIds, weight));

                if (seen.Add(Signature(candidate)))
                {
                    candidates.Enqueue(candidate, candidate.TotalWeight);
                }
            }

            if (candidates.Count == 0)
            {
                break;
            }

            paths.Add(candidates.Dequeue());
        }

        return paths;
    }

    private static double Cost(ZoneGraph graph, IReadOnlyList<int> zoneIds, GraphWeight weight)
    {
        var total = 0d;

        for (var i = 0; i < zoneIds.Count - 1; i++)
        {
            var edgeWeight = graph.Weight(zoneIds[i], zoneIds[i + 1], weight)
                ?? throw new InvalidOperationException(
                    $"Connection {zoneIds[i]} -> {zoneIds[i + 1]} is missing from the graph.");
            total += edgeWeight;
        }

        return total;
    }

    private static string Signature(ZonePath path) => string.Join('>', path.ZoneIds);
}
