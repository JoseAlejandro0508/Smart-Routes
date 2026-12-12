namespace Smart_Routes.Application.Common.Interfaces;

/// <summary>
/// Takes pessimistic row locks (SQL Server <c>UPDLOCK, HOLDLOCK</c>) inside the current transaction so
/// concurrent assignments serialize instead of racing with a check-then-insert. Keys are always
/// locked in ascending primary-key order, which is what prevents deadlocks between two requests.
/// </summary>
/// <remarks>
/// The lock is held until the surrounding <see cref="ITransactionRunner"/> transaction ends. With
/// the in-memory provider (unit tests) it does nothing.
/// </remarks>
public interface IRowLock
{
    /// <summary>Locks the given orders in ascending id order.</summary>
    Task LockOrdersAsync(IEnumerable<int> orderIds, CancellationToken cancellationToken = default);

    /// <summary>Locks the given routes in ascending id order.</summary>
    Task LockRoutesAsync(IEnumerable<int> routeIds, CancellationToken cancellationToken = default);

    /// <summary>Locks the given delivery persons in ordinal id order.</summary>
    Task LockDeliveryPersonsAsync(IEnumerable<string> deliveryPersonIds, CancellationToken cancellationToken = default);

    /// <summary>Locks the given rescheduling requests in ascending id order.</summary>
    Task LockReschedulingsAsync(IEnumerable<int> reschedulingIds, CancellationToken cancellationToken = default);
}
