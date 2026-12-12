namespace Smart_Routes.Domain.Graph;

/// <summary>
/// Directed weighted graph of the zone network (RNF-03). The nodes are zones and the edges are
/// the connections between them with their cost in meters and seconds.
/// </summary>
/// <remarks>
/// This graph lives outside the relational model: the SQL database keeps the zone data and this
/// structure keeps the topology. It is not thread-safe; the adapter that owns it synchronizes access.
/// </remarks>
public sealed class ZoneGraph
{
    private readonly Dictionary<int, Dictionary<int, ZoneConnection>> _outgoing = [];

    /// <summary>Zones currently present in the graph.</summary>
    public IReadOnlyCollection<int> ZoneIds => _outgoing.Keys;

    public bool ContainsZone(int zoneId) => _outgoing.ContainsKey(zoneId);

    /// <summary>Adds a zone. Returns false when it was already present.</summary>
    public bool AddZone(int zoneId) => _outgoing.TryAdd(zoneId, new Dictionary<int, ZoneConnection>());

    /// <summary>Removes a zone and every connection that starts or ends in it.</summary>
    public bool RemoveZone(int zoneId)
    {
        if (!_outgoing.Remove(zoneId))
        {
            return false;
        }

        foreach (var edges in _outgoing.Values)
        {
            edges.Remove(zoneId);
        }

        return true;
    }

    /// <summary>
    /// Adds or replaces a connection. Both endpoints become part of the graph.
    /// </summary>
    /// <exception cref="ArgumentException">A weight is not positive.</exception>
    public void UpsertConnection(ZoneConnection connection)
    {
        if (connection.DistanceMeters <= 0 || connection.DurationSeconds <= 0)
        {
            throw new ArgumentException(
                "The weights of a connection must be positive.",
                nameof(connection));
        }

        AddZone(connection.FromZoneId);
        AddZone(connection.ToZoneId);
        _outgoing[connection.FromZoneId][connection.ToZoneId] = connection;
    }

    /// <summary>Removes the connection between two zones. Returns false when it did not exist.</summary>
    public bool RemoveConnection(int fromZoneId, int toZoneId) =>
        _outgoing.TryGetValue(fromZoneId, out var edges) && edges.Remove(toZoneId);

    public bool HasConnection(int fromZoneId, int toZoneId) =>
        _outgoing.TryGetValue(fromZoneId, out var edges) && edges.ContainsKey(toZoneId);

    /// <summary>Connections that start at the given zone.</summary>
    public IReadOnlyCollection<ZoneConnection> GetConnections(int zoneId) =>
        _outgoing.TryGetValue(zoneId, out var edges) ? edges.Values : Array.Empty<ZoneConnection>();

    /// <summary>Weight of a connection for the given metric, or null when it does not exist.</summary>
    public double? Weight(int fromZoneId, int toZoneId, GraphWeight weight) =>
        _outgoing.TryGetValue(fromZoneId, out var edges) && edges.TryGetValue(toZoneId, out var connection)
            ? connection.Weight(weight)
            : null;
}
