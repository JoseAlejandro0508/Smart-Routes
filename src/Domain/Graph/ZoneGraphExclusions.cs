namespace Smart_Routes.Domain.Graph;

/// <summary>
/// Temporary exclusions for a path query: zones and connections that must not be used, e.g. the
/// nodes or segments of the network blocked by active incidents.
/// </summary>
public sealed record ZoneGraphExclusions(
    IReadOnlySet<int> BlockedZoneIds,
    IReadOnlySet<ZoneConnectionKey> BlockedConnections)
{
    /// <summary>No exclusions.</summary>
    public static ZoneGraphExclusions None { get; } = new(new HashSet<int>(), new HashSet<ZoneConnectionKey>());
}
