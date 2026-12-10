namespace Smart_Routes.Domain.Graph;

/// <summary>
/// A* search over the zone graph. With a zero heuristic it behaves as Dijkstra; any admissible
/// heuristic (for example the straight-line distance to the goal) keeps the result optimal.
/// </summary>
public static class ShortestPath
{
    /// <summary>
    /// Cheapest path between two zones, avoiding the blocked zones and connections.
    /// </summary>
    /// <param name="graph">Zone network.</param>
    /// <param name="startZoneId">Origin zone.</param>
    /// <param name="goalZoneId">Destination zone.</param>
    /// <param name="weight">Metric used as the edge weight.</param>
    /// <param name="exclusions">Temporarily blocked zones and connections.</param>
    /// <param name="heuristic">
    /// Estimated cost from a zone to the goal. It must be admissible (never overestimate) to keep
    /// the path optimal; when omitted it is zero.
    /// </param>
    /// <returns>The cheapest path, or null when the goal is unreachable.</returns>
    public static ZonePath? Find(
        ZoneGraph graph,
        int startZoneId,
        int goalZoneId,
        GraphWeight weight = GraphWeight.Distance,
        ZoneGraphExclusions? exclusions = null,
        Func<int, double>? heuristic = null)
    {
        var blocked = exclusions ?? ZoneGraphExclusions.None;

        if (blocked.BlockedZoneIds.Contains(startZoneId) || blocked.BlockedZoneIds.Contains(goalZoneId))
        {
            return null;
        }

        if (startZoneId == goalZoneId)
        {
            return new ZonePath([startZoneId], 0);
        }

        var estimate = heuristic ?? (_ => 0d);
        var open = new PriorityQueue<int, double>();
        var costSoFar = new Dictionary<int, double> { [startZoneId] = 0 };
        var cameFrom = new Dictionary<int, int>();

        open.Enqueue(startZoneId, estimate(startZoneId));

        while (open.TryDequeue(out var current, out _))
        {
            if (current == goalZoneId)
            {
                return Rebuild(cameFrom, costSoFar, goalZoneId);
            }

            foreach (var connection in graph.GetConnections(current))
            {
                var next = connection.ToZoneId;
                if (blocked.BlockedZoneIds.Contains(next) ||
                    blocked.BlockedConnections.Contains(new ZoneConnectionKey(current, next)))
                {
                    continue;
                }

                var tentative = costSoFar[current] + connection.Weight(weight);

                if (!costSoFar.TryGetValue(next, out var known) || tentative < known)
                {
                    costSoFar[next] = tentative;
                    cameFrom[next] = current;
                    open.Enqueue(next, tentative + estimate(next));
                }
            }
        }

        return null;
    }

    private static ZonePath Rebuild(
        Dictionary<int, int> cameFrom,
        Dictionary<int, double> costSoFar,
        int goalZoneId)
    {
        var zoneIds = new List<int> { goalZoneId };
        var current = goalZoneId;

        while (cameFrom.TryGetValue(current, out var previous))
        {
            zoneIds.Add(previous);
            current = previous;
        }

        zoneIds.Reverse();
        return new ZonePath(zoneIds, costSoFar[goalZoneId]);
    }
}
