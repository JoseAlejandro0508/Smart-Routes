using Smart_Routes.Domain.Routing;

namespace Smart_Routes.Domain.Operations;

/// <summary>
/// Availability of a delivery person during the workday, kept in the key-value store (issue #19).
/// </summary>
/// <param name="DeliveryPersonId">Delivery person.</param>
/// <param name="IsAvailable">Whether they can receive a new stop.</param>
/// <param name="Location">Last known position, or null when it is unknown.</param>
/// <param name="UpdatedAt">Moment of the last update.</param>
public sealed record DeliveryAvailability(
    string DeliveryPersonId,
    bool IsAvailable,
    GeoPoint? Location,
    DateTimeOffset UpdatedAt);
