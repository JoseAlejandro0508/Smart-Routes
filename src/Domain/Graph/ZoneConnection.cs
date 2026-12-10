namespace Smart_Routes.Domain.Graph;

/// <summary>
/// Directed connection between two zones of the network, with its cost in meters and seconds.
/// </summary>
/// <remarks>
/// The network is directed because a street can be one-way: the cost of going from A to B
/// can differ from the cost of going from B to A.
/// </remarks>
public sealed record ZoneConnection(int FromZoneId, int ToZoneId, double DistanceMeters, double DurationSeconds)
{
    /// <summary>Weight of the connection for the chosen metric.</summary>
    /// <exception cref="ArgumentOutOfRangeException">The metric is not known.</exception>
    public double Weight(GraphWeight weight) => weight switch
    {
        GraphWeight.Distance => DistanceMeters,
        GraphWeight.Duration => DurationSeconds,
        _ => throw new ArgumentOutOfRangeException(nameof(weight), weight, "Unknown graph weight metric.")
    };
}

/// <summary>Identifies a directed connection by its endpoints.</summary>
public readonly record struct ZoneConnectionKey(int FromZoneId, int ToZoneId);
