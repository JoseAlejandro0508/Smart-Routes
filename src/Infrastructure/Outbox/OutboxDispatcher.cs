using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.Logging;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Common.Outbox;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Operations;
using Smart_Routes.Infrastructure.Data;

namespace Smart_Routes.Infrastructure.Outbox;

/// <summary>
/// Applies pending outbox messages to the operational store (issue #19). Rows are claimed with
/// row locks, applied one by one and marked as processed in the same transaction, so several
/// workers can run at once without repeating a message.
/// </summary>
public sealed class OutboxDispatcher
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private readonly ApplicationDbContext _context;
    private readonly IOperationalStateStore _store;
    private readonly OutboxOptions _options;
    private readonly TimeProvider _timeProvider;
    private readonly ILogger<OutboxDispatcher> _logger;

    /// <summary>Creates the dispatcher.</summary>
    public OutboxDispatcher(
        ApplicationDbContext context,
        IOperationalStateStore store,
        OutboxOptions options,
        TimeProvider timeProvider,
        ILogger<OutboxDispatcher> logger)
    {
        _context = context;
        _store = store;
        _options = options;
        _timeProvider = timeProvider;
        _logger = logger;
    }

    /// <summary>Processes the next batch of pending messages.</summary>
    /// <returns>Number of messages processed (applied or failed).</returns>
    public async Task<int> ProcessPendingAsync(CancellationToken cancellationToken)
    {
        // PostgreSQL retries transient failures, so the batch transaction must run inside the
        // execution strategy. With a non-relational store the strategy just runs the operation.
        var strategy = _context.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(() => ProcessBatchAsync(cancellationToken));
    }

    private async Task<int> ProcessBatchAsync(CancellationToken cancellationToken)
    {
        IDbContextTransaction? transaction = null;

        try
        {
            // The locks of the claim are held until the batch is saved and committed.
            if (_context.Database.IsRelational())
            {
                transaction = await _context.Database.BeginTransactionAsync(cancellationToken);
            }

            var messages = await ClaimAsync(cancellationToken);
            if (messages.Count == 0)
            {
                if (transaction is not null)
                {
                    await transaction.CommitAsync(cancellationToken);
                }

                return 0;
            }

            var now = _timeProvider.GetUtcNow();
            foreach (var message in messages)
            {
                await ProcessAsync(message, now, cancellationToken);
            }

            await _context.SaveChangesAsync(cancellationToken);

            if (transaction is not null)
            {
                await transaction.CommitAsync(cancellationToken);
            }

            return messages.Count;
        }
        catch
        {
            if (transaction is not null)
            {
                await transaction.RollbackAsync(CancellationToken.None);
            }

            throw;
        }
        finally
        {
            if (transaction is not null)
            {
                await transaction.DisposeAsync();
            }
        }
    }

    /// <summary>
    /// Takes a batch of pending messages. In PostgreSQL the rows keep a FOR UPDATE lock until the
    /// transaction ends, and SKIP LOCKED lets other workers take different rows.
    /// </summary>
    private async Task<List<OutboxMessage>> ClaimAsync(CancellationToken cancellationToken)
    {
        if (_context.Database.IsRelational())
        {
            return await _context.OutboxMessages
                .FromSqlRaw(
                    "SELECT * FROM \"OutboxMessages\" WHERE \"ProcessedOn\" IS NULL " +
                    "ORDER BY \"OccurredOn\" FOR UPDATE SKIP LOCKED LIMIT {0}",
                    _options.BatchSize)
                .ToListAsync(cancellationToken);
        }

        return await _context.OutboxMessages
            .Where(message => message.ProcessedOn == null)
            .OrderBy(message => message.OccurredOn)
            .Take(_options.BatchSize)
            .ToListAsync(cancellationToken);
    }

    private async Task ProcessAsync(OutboxMessage message, DateTimeOffset now, CancellationToken cancellationToken)
    {
        try
        {
            await DispatchAsync(message, cancellationToken);

            message.ProcessedOn = now;
            message.Error = null;
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            message.Attempts++;
            message.Error = Truncate(exception.Message);

            if (message.Attempts >= _options.MaxAttempts)
            {
                // Poison message: it is marked as processed so it stops being retried forever.
                message.ProcessedOn = now;
                _logger.LogError(exception, "Outbox message {MessageId} abandoned after {Attempts} attempts.", message.Id, message.Attempts);
            }
            else
            {
                _logger.LogWarning(exception, "Outbox message {MessageId} failed (attempt {Attempts}).", message.Id, message.Attempts);
            }
        }
    }

    private async Task DispatchAsync(OutboxMessage message, CancellationToken cancellationToken)
    {
        switch (message.Type)
        {
            case OutboxMessageTypes.StopState:
                await _store.SetStopStateAsync(
                    JsonSerializer.Deserialize<StopOperationalState>(message.Content, JsonOptions)
                        ?? throw new InvalidOperationException($"Empty stop state in outbox message {message.Id}."),
                    cancellationToken);
                break;

            case OutboxMessageTypes.OperationalUpdate:
                await _store.ApplyAsync(
                    JsonSerializer.Deserialize<OperationalUpdate>(message.Content, JsonOptions)
                        ?? throw new InvalidOperationException($"Empty operational update in outbox message {message.Id}."),
                    cancellationToken);
                break;

            default:
                throw new InvalidOperationException($"Unknown outbox message type '{message.Type}'.");
        }
    }

    private static string Truncate(string value) => value.Length <= 2000 ? value : value[..2000];
}
