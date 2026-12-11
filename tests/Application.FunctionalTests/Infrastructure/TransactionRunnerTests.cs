using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Infrastructure.Data;
using Smart_Routes.Infrastructure.Outbox;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Smart_Routes.Application.FunctionalTests.Infrastructure;

/// <summary>
/// Regression for the route generation failure: SQL Server is registered with retry-on-failure,
/// so a user-initiated transaction must run inside the execution strategy. Opening it by hand
/// throws <c>InvalidOperationException</c> ("The configured execution strategy ... does not
/// support user-initiated transactions") as soon as a query runs inside the transaction.
/// </summary>
public class TransactionRunnerTests : TestBase
{
    [Test]
    public async Task RunsAQueryInsideTheTransactionWithTheSqlServerRetryStrategyEnabled()
    {
        using var scope = FunctionalTestSetup.ScopeFactory.CreateScope();
        var runner = scope.ServiceProvider.GetRequiredService<ITransactionRunner>();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        var count = await runner.ExecuteAsync(
            cancellationToken => context.Orders.CountAsync(cancellationToken),
            CancellationToken.None);

        count.ShouldBeGreaterThanOrEqualTo(0);
    }

    [Test]
    public async Task TheOutboxBatchAlsoRunsInsideTheTransactionStrategy()
    {
        using var scope = FunctionalTestSetup.ScopeFactory.CreateScope();
        var dispatcher = scope.ServiceProvider.GetRequiredService<OutboxDispatcher>();

        var processed = await dispatcher.ProcessPendingAsync(CancellationToken.None);

        processed.ShouldBeGreaterThanOrEqualTo(0);
    }
}
