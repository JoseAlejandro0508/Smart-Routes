namespace Smart_Routes.Domain.Operations;

/// <summary>
/// Compound mutation of the operational state: the availability of a delivery person and the
/// status of the stop they are serving, applied atomically (issue #19).
/// </summary>
/// <param name="OperationId">
/// Idempotency key, unique per change (for example the id of the outbox message). Repeating an
/// operation that was already applied has no effect.
/// </param>
/// <param name="Availability">Availability to store.</param>
/// <param name="Stop">Stop status to store, or null when only the availability changes.</param>
public sealed record OperationalUpdate(
    string OperationId,
    DeliveryAvailability Availability,
    StopOperationalState? Stop);
