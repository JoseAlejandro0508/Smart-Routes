namespace Smart_Routes.Infrastructure.Outbox;

/// <summary>Configuration of the outbox worker (issue #19).</summary>
public sealed class OutboxOptions
{
    /// <summary>Configuration section that holds the options.</summary>
    public const string SectionName = "Outbox";

    /// <summary>Whether the worker runs. Tests turn it off to control when messages are processed.</summary>
    public bool Enabled { get; set; } = true;

    /// <summary>Seconds between polls.</summary>
    public int PollIntervalSeconds { get; set; } = 5;

    /// <summary>Messages taken per poll.</summary>
    public int BatchSize { get; set; } = 20;

    /// <summary>Attempts before a message is abandoned (marked as processed with the error kept).</summary>
    public int MaxAttempts { get; set; } = 5;
}
