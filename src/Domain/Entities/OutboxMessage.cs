namespace Smart_Routes.Domain.Entities;

/// <summary>
/// Row of the transactional outbox (issue #19). It is written in the same transaction as the
/// business change and later applied to the operational store by an idempotent worker.
/// </summary>
public class OutboxMessage
{
    /// <summary>Message identifier; also the idempotency key of the applied operation.</summary>
    public Guid Id { get; set; } = Guid.NewGuid();

    /// <summary>Kind of payload, used by the worker to dispatch it.</summary>
    public required string Type { get; set; }

    /// <summary>JSON payload.</summary>
    public required string Content { get; set; }

    /// <summary>Moment the business change happened.</summary>
    public DateTimeOffset OccurredOn { get; set; }

    /// <summary>Moment it was applied, or null while it is pending (or abandoned after max attempts).</summary>
    public DateTimeOffset? ProcessedOn { get; set; }

    /// <summary>Failed attempts so far.</summary>
    public int Attempts { get; set; }

    /// <summary>Last error, kept for diagnosis.</summary>
    public string? Error { get; set; }
}
