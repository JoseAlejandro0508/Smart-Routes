namespace Smart_Routes.Application.Common.Outbox;

/// <summary>
/// Values stored in <see cref="Domain.Entities.OutboxMessage.Type"/> (issue #19). The worker uses
/// them to decide how to apply the payload to the operational store.
/// </summary>
public static class OutboxMessageTypes
{
    /// <summary>Payload is a <see cref="Domain.Operations.StopOperationalState"/>.</summary>
    public const string StopState = "operational-state.stop";

    /// <summary>Payload is a <see cref="Domain.Operations.OperationalUpdate"/> (availability and stop together).</summary>
    public const string OperationalUpdate = "operational-state.compound";
}
