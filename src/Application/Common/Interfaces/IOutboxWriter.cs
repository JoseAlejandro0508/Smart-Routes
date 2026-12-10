using Smart_Routes.Domain.Operations;

namespace Smart_Routes.Application.Common.Interfaces;

/// <summary>
/// Writes operational changes into the transactional outbox (issue #19). The rows are added to the
/// current unit of work, so they are committed in the same transaction as the business change.
/// </summary>
public interface IOutboxWriter
{
    /// <summary>Queues the new state of a stop.</summary>
    void EnqueueStopState(StopOperationalState stop);

    /// <summary>Queues a compound change of availability and stop state.</summary>
    void EnqueueOperationalUpdate(OperationalUpdate update);
}
