using Microsoft.EntityFrameworkCore;
using Microsoft.Data.SqlClient;
using Smart_Routes.Application.Common.Exceptions;
using Smart_Routes.Application.Common.Interfaces;

namespace Smart_Routes.Infrastructure.Data;

/// <summary>
/// SQL Server pessimistic row locks for the assignment operations (issue #9, #11, #14-#18).
/// </summary>
/// <remarks>
/// Every key is locked one by one in ascending primary-key order. UPDLOCK keeps other writers out and
/// HOLDLOCK makes the lock last until the transaction ends. NOWAIT makes a taken resource answer at
/// once with a 409 Conflict instead of waiting: the loser of a race never duplicates the assignment.
/// </remarks>
public sealed class PessimisticRowLock : IRowLock
{
    private readonly ApplicationDbContext _context;

    /// <summary>Creates the lock over the current unit of work.</summary>
    public PessimisticRowLock(ApplicationDbContext context) => _context = context;

    /// <inheritdoc />
    public Task LockOrdersAsync(IEnumerable<int> orderIds, CancellationToken cancellationToken = default) =>
        LockAsync("Orders", "Id", orderIds.Order().Select(id => (object)id), cancellationToken);

    /// <inheritdoc />
    public Task LockRoutesAsync(IEnumerable<int> routeIds, CancellationToken cancellationToken = default) =>
        LockAsync("Routes", "Id", routeIds.Order().Select(id => (object)id), cancellationToken);

    /// <inheritdoc />
    public Task LockDeliveryPersonsAsync(IEnumerable<string> deliveryPersonIds, CancellationToken cancellationToken = default) =>
        LockAsync(
            "DeliveryPersons",
            "Id",
            deliveryPersonIds.Order(StringComparer.Ordinal).Select(id => (object)id),
            cancellationToken);

    /// <inheritdoc />
    public Task LockReschedulingsAsync(IEnumerable<int> reschedulingIds, CancellationToken cancellationToken = default) =>
        LockAsync("Reschedulings", "Id", reschedulingIds.Order().Select(id => (object)id), cancellationToken);

    private async Task LockAsync(
        string table,
        string keyColumn,
        IEnumerable<object> keys,
        CancellationToken cancellationToken)
    {
        // Unit tests run on the in-memory provider, which has no SQL locks.
        if (!_context.Database.IsRelational())
        {
            return;
        }

        foreach (var key in keys)
        {
            var sql = "SELECT 1 FROM [" + table + "] WITH (UPDLOCK, HOLDLOCK, NOWAIT) WHERE [" + keyColumn + "] = @p0";
            try
            {
                await _context.Database.ExecuteSqlRawAsync(
                    sql,
                    [new SqlParameter("@p0", key)],
                    cancellationToken);
            }
            catch (SqlException exception) when (exception.Number == 1222)
            {
                // Lock request timeout: another transaction already holds the row.
                throw new ConflictException(
                    $"El recurso de {table} ya está siendo modificado por otra operación; reintente.");
            }
        }
    }
}
