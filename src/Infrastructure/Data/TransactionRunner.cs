using Microsoft.EntityFrameworkCore;
using Smart_Routes.Application.Common.Interfaces;

namespace Smart_Routes.Infrastructure.Data;

/// <summary>
/// Opens a SQL Server transaction around a unit of work (issue #9, #11, #14-#18). The in-memory
/// provider has no transactions, so the operation runs as is.
/// </summary>
public sealed class TransactionRunner : ITransactionRunner
{
    private readonly ApplicationDbContext _context;

    /// <summary>Creates the runner.</summary>
    public TransactionRunner(ApplicationDbContext context) => _context = context;

    /// <inheritdoc />
    public async Task<T> ExecuteAsync<T>(Func<CancellationToken, Task<T>> operation, CancellationToken cancellationToken)
    {
        if (!_context.Database.IsRelational())
        {
            return await operation(cancellationToken);
        }

        // SQL Server is configured to retry transient failures, so EF requires the whole
        // transaction to run inside the execution strategy; opening it by hand throws.
        var strategy = _context.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async () =>
        {
            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);

            var result = await operation(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            return result;
        });
    }

    /// <inheritdoc />
    public Task ExecuteAsync(Func<CancellationToken, Task> operation, CancellationToken cancellationToken) =>
        ExecuteAsync(
            async token =>
            {
                await operation(token);
                return true;
            },
            cancellationToken);
}
