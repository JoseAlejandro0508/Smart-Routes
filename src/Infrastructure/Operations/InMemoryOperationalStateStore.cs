using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Domain.Operations;
using Smart_Routes.Domain.Routing;

namespace Smart_Routes.Infrastructure.Operations;

/// <summary>
/// In-memory operational state store: the equivalent key-value engine for environments without
/// Redis. Mutations are atomic (a single lock) and idempotent by operation id, mirroring the Lua
/// scripts of the Redis adapter.
/// </summary>
public sealed class InMemoryOperationalStateStore : IOperationalStateStore
{
    private readonly object _gate = new();
    private readonly Dictionary<string, DeliveryAvailability> _availability = [];
    private readonly Dictionary<int, StopOperationalState> _stops = [];
    private readonly HashSet<string> _appliedOperations = [];

    public Task SetAvailabilityAsync(DeliveryAvailability availability, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();

        lock (_gate)
        {
            _availability[availability.DeliveryPersonId] = availability;
        }

        return Task.CompletedTask;
    }

    public Task<DeliveryAvailability?> GetAvailabilityAsync(string deliveryPersonId, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();

        lock (_gate)
        {
            return Task.FromResult(_availability.TryGetValue(deliveryPersonId, out var availability)
                ? availability
                : null);
        }
    }

    public Task<IReadOnlyList<DeliveryAvailability>> FindAvailableNearAsync(
        GeoPoint center,
        double radiusMeters,
        int limit = 50,
        CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        Guard.Against.NegativeOrZero(radiusMeters);
        Guard.Against.NegativeOrZero(limit);

        lock (_gate)
        {
            IReadOnlyList<DeliveryAvailability> result = _availability.Values
                .Where(availability => availability.IsAvailable && availability.Location.HasValue)
                .Select(availability => (
                    Availability: availability,
                    Meters: GeoDistance.HaversineMeters(center, availability.Location!.Value)))
                .Where(candidate => candidate.Meters <= radiusMeters)
                .OrderBy(candidate => candidate.Meters)
                .Take(limit)
                .Select(candidate => candidate.Availability)
                .ToList();

            return Task.FromResult(result);
        }
    }

    public Task<double?> DistanceAsync(string deliveryPersonId, int stopId, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();

        lock (_gate)
        {
            double? meters =
                _availability.TryGetValue(deliveryPersonId, out var availability) &&
                availability.Location is { } personLocation &&
                _stops.TryGetValue(stopId, out var stop) &&
                stop.Location is { } stopLocation
                    ? GeoDistance.HaversineMeters(personLocation, stopLocation)
                    : null;

            return Task.FromResult(meters);
        }
    }

    public Task SetStopStateAsync(StopOperationalState stop, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();

        lock (_gate)
        {
            _stops[stop.StopId] = stop;
        }

        return Task.CompletedTask;
    }

    public Task<StopOperationalState?> GetStopStateAsync(int stopId, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();

        lock (_gate)
        {
            return Task.FromResult(_stops.TryGetValue(stopId, out var stop) ? stop : null);
        }
    }

    public Task<bool> ApplyAsync(OperationalUpdate update, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();

        lock (_gate)
        {
            // Idempotency: the same operation is applied only once.
            if (!_appliedOperations.Add(update.OperationId))
            {
                return Task.FromResult(false);
            }

            _availability[update.Availability.DeliveryPersonId] = update.Availability;
            if (update.Stop is { } stop)
            {
                _stops[stop.StopId] = stop;
            }

            return Task.FromResult(true);
        }
    }
}
