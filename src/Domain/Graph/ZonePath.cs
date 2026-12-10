namespace Smart_Routes.Domain.Graph;

/// <summary>A path through the zone graph: the visited zones in order and its total weight.</summary>
/// <param name="ZoneIds">Zones visited, from the start to the goal.</param>
/// <param name="TotalWeight">Sum of the weights of its connections, in the metric of the query.</param>
public sealed record ZonePath(IReadOnlyList<int> ZoneIds, double TotalWeight);
