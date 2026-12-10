using Smart_Routes.Domain.Operations;
using Smart_Routes.Domain.Routing;

namespace Smart_Routes.Application.Common.Interfaces;

/// <summary>
/// Transient operational state kept in the key-value store (issue #19): the availability of the
/// delivery persons and the status of the stops being served. It is the single source of truth
/// for this state, so the relational model has no columns for it.
/// </summary>
/// <remarks>
/// Implemented over Redis with geo sets (GEOADD/GEOSEARCH/GEODIST) and atomic Lua scripts for the
/// compound mutations.
/// </remarks>
public interface IOperationalStateStore
{
    /// <summary>Stores the availability and last known location of a delivery person.</summary>
    Task SetAvailabilityAsync(DeliveryAvailability availability, CancellationToken cancellationToken = default);

    /// <summary>Availability of a delivery person, or null when it is not stored.</summary>
    Task<DeliveryAvailability?> GetAvailabilityAsync(string deliveryPersonId, CancellationToken cancellationToken = default);

    /// <summary>
    /// Available delivery persons inside a radius around a point, nearest first.
    /// </summary>
    /// <param name="center">Point to measure from.</param>
    /// <param name="radiusMeters">Search radius in meters.</param>
    /// <param name="limit">Maximum number of delivery persons to return.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    Task<IReadOnlyList<DeliveryAvailability>> FindAvailableNearAsync(
        GeoPoint center,
        double radiusMeters,
        int limit = 50,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Distance in meters between a delivery person and a stop, or null when either of them has no
    /// stored location.
    /// </summary>
    Task<double?> DistanceAsync(string deliveryPersonId, int stopId, CancellationToken cancellationToken = default);

    /// <summary>Stores the status of a stop.</summary>
    Task SetStopStateAsync(StopOperationalState stop, CancellationToken cancellationToken = default);

    /// <summary>Status of a stop, or null when it is not stored.</summary>
    Task<StopOperationalState?> GetStopStateAsync(int stopId, CancellationToken cancellationToken = default);

    /// <summary>
    /// Applies the availability and the stop status together, atomically. The operation id makes
    /// it idempotent.
    /// </summary>
    /// <returns>True when the update was applied, false when it had already been applied.</returns>
    Task<bool> ApplyAsync(OperationalUpdate update, CancellationToken cancellationToken = default);
}
