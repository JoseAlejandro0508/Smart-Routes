using Smart_Routes.Application.Common.Interfaces;

namespace Smart_Routes.Application.UnitTests.Common;

/// <summary>
/// Row lock for the in-memory provider, which has no SQL locks: the real adapter does nothing there
/// either. The concurrent behaviour is covered by the functional tests against SQL Server.
/// </summary>
public sealed class NoOpRowLock : IRowLock
{
    public Task LockOrdersAsync(IEnumerable<int> orderIds, CancellationToken cancellationToken = default) => Task.CompletedTask;

    public Task LockRoutesAsync(IEnumerable<int> routeIds, CancellationToken cancellationToken = default) => Task.CompletedTask;

    public Task LockDeliveryPersonsAsync(IEnumerable<string> deliveryPersonIds, CancellationToken cancellationToken = default) => Task.CompletedTask;

    public Task LockReschedulingsAsync(IEnumerable<int> reschedulingIds, CancellationToken cancellationToken = default) => Task.CompletedTask;
}

/// <summary>Transaction runner that just runs the operation, like the in-memory adapter of the real one.</summary>
public sealed class ImmediateTransactionRunner : ITransactionRunner
{
    public Task<T> ExecuteAsync<T>(Func<CancellationToken, Task<T>> operation, CancellationToken cancellationToken) =>
        operation(cancellationToken);

    public Task ExecuteAsync(Func<CancellationToken, Task> operation, CancellationToken cancellationToken) =>
        operation(cancellationToken);
}
