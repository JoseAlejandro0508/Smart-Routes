using Smart_Routes.Domain.Graph;

namespace Smart_Routes.Application.Common.Interfaces;

/// <summary>
/// Zone network graph (RNF-03), kept outside the relational model. The graph stores the topology
/// and the cost of each connection; the zone data itself stays in the SQL database.
/// </summary>
/// <remarks>
/// Implemented by a graph engine adapter (Neo4j + GDS, or an equivalent in-memory engine).
/// </remarks>
public interface IZoneGraphService
{
    /// <summary>Adds a zone node, or keeps it when it already exists.</summary>
    Task UpsertZoneAsync(int zoneId, CancellationToken cancellationToken = default);

    /// <summary>Removes a zone node and every connection that starts or ends in it.</summary>
    Task RemoveZoneAsync(int zoneId, CancellationToken cancellationToken = default);

    /// <summary>Adds or replaces a connection between two zones.</summary>
    Task UpsertConnectionAsync(ZoneConnection connection, CancellationToken cancellationToken = default);

    /// <summary>Removes the connection between two zones.</summary>
    Task RemoveConnectionAsync(int fromZoneId, int toZoneId, CancellationToken cancellationToken = default);

    /// <summary>
    /// Cheapest path between two zones (A*), excluding the temporarily blocked zones and
    /// connections (for example the segments affected by active incidents).
    /// </summary>
    /// <returns>The cheapest path, or null when the goal is unreachable.</returns>
    Task<ZonePath?> FindShortestPathAsync(
        int fromZoneId,
        int toZoneId,
        GraphWeight weight = GraphWeight.Distance,
        ZoneGraphExclusions? exclusions = null,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Up to <paramref name="maxPaths"/> cheapest alternative paths between two zones (Yen's
    /// algorithm), ordered by cost and excluding blocked zones and connections.
    /// </summary>
    Task<IReadOnlyList<ZonePath>> FindAlternativePathsAsync(
        int fromZoneId,
        int toZoneId,
        int maxPaths,
        GraphWeight weight = GraphWeight.Distance,
        ZoneGraphExclusions? exclusions = null,
        CancellationToken cancellationToken = default);
}
