using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Domain.Graph;

namespace Smart_Routes.Infrastructure.Graph;

/// <summary>
/// In-memory graph adapter: implements the zone graph port with the domain A* and Yen algorithms.
/// It is the equivalent graph engine for environments without a Neo4j server; a Neo4j adapter can
/// replace it behind the same port.
/// </summary>
public sealed class InMemoryZoneGraphService : IZoneGraphService
{
    private readonly ZoneGraph _graph = new();
    private readonly object _gate = new();

    public Task UpsertZoneAsync(int zoneId, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        lock (_gate)
        {
            _graph.AddZone(zoneId);
        }

        return Task.CompletedTask;
    }

    public Task RemoveZoneAsync(int zoneId, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        lock (_gate)
        {
            _graph.RemoveZone(zoneId);
        }

        return Task.CompletedTask;
    }

    public Task UpsertConnectionAsync(ZoneConnection connection, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        lock (_gate)
        {
            _graph.UpsertConnection(connection);
        }

        return Task.CompletedTask;
    }

    public Task RemoveConnectionAsync(int fromZoneId, int toZoneId, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        lock (_gate)
        {
            _graph.RemoveConnection(fromZoneId, toZoneId);
        }

        return Task.CompletedTask;
    }

    public Task<ZonePath?> FindShortestPathAsync(
        int fromZoneId,
        int toZoneId,
        GraphWeight weight = GraphWeight.Distance,
        ZoneGraphExclusions? exclusions = null,
        CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        lock (_gate)
        {
            return Task.FromResult(ShortestPath.Find(_graph, fromZoneId, toZoneId, weight, exclusions));
        }
    }

    public Task<IReadOnlyList<ZonePath>> FindAlternativePathsAsync(
        int fromZoneId,
        int toZoneId,
        int maxPaths,
        GraphWeight weight = GraphWeight.Distance,
        ZoneGraphExclusions? exclusions = null,
        CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        lock (_gate)
        {
            return Task.FromResult(KShortestPaths.Find(_graph, fromZoneId, toZoneId, maxPaths, weight, exclusions));
        }
    }
}
