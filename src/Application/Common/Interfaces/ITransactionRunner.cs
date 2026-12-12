namespace Smart_Routes.Application.Common.Interfaces;

/// <summary>
/// Runs a unit of work inside a database transaction when the provider supports it (SQL Server).
/// The in-memory provider used by unit tests has no transactions, so the operation simply runs.
/// </summary>
public interface ITransactionRunner
{
    /// <summary>Runs <paramref name="operation"/> and commits when it finishes without an exception.</summary>
    Task<T> ExecuteAsync<T>(Func<CancellationToken, Task<T>> operation, CancellationToken cancellationToken);

    /// <summary>Runs <paramref name="operation"/> and commits when it finishes without an exception.</summary>
    Task ExecuteAsync(Func<CancellationToken, Task> operation, CancellationToken cancellationToken);
}
