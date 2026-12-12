namespace Smart_Routes.Infrastructure.Operations;

/// <summary>
/// Configuration of the Redis operational state store (issue #19).
/// </summary>
public sealed class RedisOperationalStateOptions
{
    /// <summary>Configuration section that holds the options.</summary>
    public const string SectionName = "OperationalState";

    /// <summary>
    /// Prefix of every key used by the store, so several applications can share one Redis.
    /// </summary>
    public string KeyPrefix { get; set; } = "smart-routes:ops";
}
