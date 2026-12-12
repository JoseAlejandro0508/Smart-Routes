using System.Text.Json;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Common.Outbox;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Operations;

namespace Smart_Routes.Infrastructure.Outbox;

/// <summary>
/// Adds outbox rows to the current <see cref="IApplicationDbContext"/> unit of work (issue #19).
/// The caller's <c>SaveChanges</c> commits them together with the business change.
/// </summary>
public sealed class OutboxWriter : IOutboxWriter
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private readonly IApplicationDbContext _context;
    private readonly TimeProvider _timeProvider;

    /// <summary>Creates the writer.</summary>
    public OutboxWriter(IApplicationDbContext context, TimeProvider timeProvider)
    {
        _context = context;
        _timeProvider = timeProvider;
    }

    /// <inheritdoc />
    public void EnqueueStopState(StopOperationalState stop)
    {
        Guard.Against.Null(stop);
        Add(OutboxMessageTypes.StopState, stop);
    }

    /// <inheritdoc />
    public void EnqueueOperationalUpdate(OperationalUpdate update)
    {
        Guard.Against.Null(update);

        // The message id is the idempotency key the store uses, so the payload carries it.
        var id = Guid.NewGuid();
        Add(
            OutboxMessageTypes.OperationalUpdate,
            update with { OperationId = id.ToString() },
            id);
    }

    private void Add(string type, object payload, Guid? id = null)
    {
        _context.OutboxMessages.Add(new OutboxMessage
        {
            Id = id ?? Guid.NewGuid(),
            Type = type,
            Content = JsonSerializer.Serialize(payload, JsonOptions),
            OccurredOn = _timeProvider.GetUtcNow()
        });
    }
}
