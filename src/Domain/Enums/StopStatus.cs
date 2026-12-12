namespace Smart_Routes.Domain.Enums;

/// <summary>
/// Transient status of a stop being served (issue #19). It lives in the key-value store, not in
/// the relational model.
/// </summary>
public enum StopStatus
{
    /// <summary>Not visited yet.</summary>
    Pending = 0,

    /// <summary>The delivery person is at the stop or on the way to it.</summary>
    InProgress = 1,

    /// <summary>All the orders of the stop were delivered.</summary>
    Completed = 2,

    /// <summary>The stop could not be served.</summary>
    Failed = 3
}
