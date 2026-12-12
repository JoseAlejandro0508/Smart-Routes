using Smart_Routes.Domain.Enums;
using Smart_Routes.Domain.Routing;

namespace Smart_Routes.Domain.Operations;

/// <summary>
/// Transient state of a stop being served, kept in the key-value store (issue #19): its status,
/// the orders consolidated there and its position for distance queries.
/// </summary>
/// <param name="StopId">Stop identifier.</param>
/// <param name="RouteId">Route that is serving the stop.</param>
/// <param name="Status">Current status of the stop.</param>
/// <param name="OrderIds">Orders consolidated at the stop.</param>
/// <param name="Location">Stop position, or null when it is not located on the map.</param>
/// <param name="UpdatedAt">Moment of the last update.</param>
public sealed record StopOperationalState(
    int StopId,
    int RouteId,
    StopStatus Status,
    IReadOnlyList<int> OrderIds,
    GeoPoint? Location,
    DateTimeOffset UpdatedAt);
