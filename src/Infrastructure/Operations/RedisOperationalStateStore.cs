using System.Globalization;
using System.Text.Json;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Domain.Operations;
using Smart_Routes.Domain.Routing;
using StackExchange.Redis;

namespace Smart_Routes.Infrastructure.Operations;

/// <summary>
/// Redis adapter of <see cref="IOperationalStateStore"/> (issue #19). Locations live in one
/// geospatial sorted set (<c>GEOADD</c>/<c>GEOSEARCH</c>/<c>GEODIST</c>), the state itself in hashes
/// and the applied operation ids in a set.
/// </summary>
/// <remarks>
/// Every mutation runs as a Lua script so the hash and the geospatial set change together. Scripts
/// are sent with <c>EVALSHA</c>; when Redis answers <c>NOSCRIPT</c> (restart, <c>SCRIPT FLUSH</c>)
/// they are loaded again and the command is retried.
/// </remarks>
public sealed class RedisOperationalStateStore : IOperationalStateStore
{
    private const string DeliveryPersonPrefix = "dp:";
    private const string StopPrefix = "stop:";

    /// <summary>Stores the availability and moves the delivery person in the geo set.</summary>
    /// <remarks>
    /// KEYS[1] availability hash, KEYS[2] geospatial set.
    /// ARGV[1] delivery person id, ARGV[2] JSON, ARGV[3] longitude (empty to remove), ARGV[4] latitude.
    /// </remarks>
    private const string SetAvailabilityScript = """
        redis.call('HSET', KEYS[1], ARGV[1], ARGV[2])
        if ARGV[3] ~= '' and ARGV[4] ~= '' then
            redis.call('GEOADD', KEYS[2], ARGV[3], ARGV[4], 'dp:' .. ARGV[1])
        else
            redis.call('ZREM', KEYS[2], 'dp:' .. ARGV[1])
        end
        return 1
        """;

    /// <summary>Stores the stop state and moves the stop in the geo set.</summary>
    /// <remarks>
    /// KEYS[1] stops hash, KEYS[2] geospatial set.
    /// ARGV[1] stop id, ARGV[2] JSON, ARGV[3] longitude (empty to remove), ARGV[4] latitude.
    /// </remarks>
    private const string SetStopScript = """
        redis.call('HSET', KEYS[1], ARGV[1], ARGV[2])
        if ARGV[3] ~= '' and ARGV[4] ~= '' then
            redis.call('GEOADD', KEYS[2], ARGV[3], ARGV[4], 'stop:' .. ARGV[1])
        else
            redis.call('ZREM', KEYS[2], 'stop:' .. ARGV[1])
        end
        return 1
        """;

    /// <summary>
    /// Applies the availability and the stop together, only once per operation id.
    /// </summary>
    /// <remarks>
    /// KEYS[1] applied operations, KEYS[2] availability hash, KEYS[3] geospatial set, KEYS[4] stops hash.
    /// ARGV[1] operation id, ARGV[2] delivery person id, ARGV[3] availability JSON, ARGV[4] longitude,
    /// ARGV[5] latitude, ARGV[6] stop id, ARGV[7] stop JSON, ARGV[8] longitude, ARGV[9] latitude.
    /// </remarks>
    private const string ApplyScript = """
        if redis.call('SISMEMBER', KEYS[1], ARGV[1]) == 1 then
            return 0
        end
        redis.call('SADD', KEYS[1], ARGV[1])
        redis.call('HSET', KEYS[2], ARGV[2], ARGV[3])
        if ARGV[4] ~= '' and ARGV[5] ~= '' then
            redis.call('GEOADD', KEYS[3], ARGV[4], ARGV[5], 'dp:' .. ARGV[2])
        else
            redis.call('ZREM', KEYS[3], 'dp:' .. ARGV[2])
        end
        if ARGV[6] ~= '' then
            redis.call('HSET', KEYS[4], ARGV[6], ARGV[7])
            if ARGV[8] ~= '' and ARGV[9] ~= '' then
                redis.call('GEOADD', KEYS[3], ARGV[8], ARGV[9], 'stop:' .. ARGV[6])
            else
                redis.call('ZREM', KEYS[3], 'stop:' .. ARGV[6])
            end
        end
        return 1
        """;

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private readonly IConnectionMultiplexer _multiplexer;
    private readonly IDatabase _database;
    private readonly RedisOperationalStateOptions _options;
    private readonly LuaScript _setAvailability = new(SetAvailabilityScript);
    private readonly LuaScript _setStop = new(SetStopScript);
    private readonly LuaScript _apply = new(ApplyScript);

    /// <summary>Creates the adapter over an open Redis connection.</summary>
    public RedisOperationalStateStore(IConnectionMultiplexer multiplexer, RedisOperationalStateOptions options)
    {
        _multiplexer = multiplexer;
        _database = multiplexer.GetDatabase();
        _options = options;
    }

    private RedisKey GeoKey => $"{_options.KeyPrefix}:geo";
    private RedisKey AvailabilityKey => $"{_options.KeyPrefix}:availability";
    private RedisKey StopsKey => $"{_options.KeyPrefix}:stops";
    private RedisKey AppliedOperationsKey => $"{_options.KeyPrefix}:operations";

    /// <inheritdoc />
    public async Task SetAvailabilityAsync(DeliveryAvailability availability, CancellationToken cancellationToken = default)
    {
        Guard.Against.Null(availability);
        cancellationToken.ThrowIfCancellationRequested();

        var location = availability.Location;
        await ExecuteScriptAsync(
            _setAvailability,
            [AvailabilityKey, GeoKey],
            [
                availability.DeliveryPersonId,
                JsonSerializer.Serialize(availability, JsonOptions),
                Coordinate(location?.Longitude),
                Coordinate(location?.Latitude)
            ],
            cancellationToken);
    }

    /// <inheritdoc />
    public async Task<DeliveryAvailability?> GetAvailabilityAsync(string deliveryPersonId, CancellationToken cancellationToken = default)
    {
        Guard.Against.NullOrEmpty(deliveryPersonId);
        cancellationToken.ThrowIfCancellationRequested();

        var value = await _database.HashGetAsync(AvailabilityKey, deliveryPersonId);
        return value.IsNull ? null : JsonSerializer.Deserialize<DeliveryAvailability>(value.ToString(), JsonOptions);
    }

    /// <inheritdoc />
    public async Task<IReadOnlyList<DeliveryAvailability>> FindAvailableNearAsync(
        GeoPoint center,
        double radiusMeters,
        int limit = 50,
        CancellationToken cancellationToken = default)
    {
        Guard.Against.NegativeOrZero(radiusMeters);
        Guard.Against.NegativeOrZero(limit);
        cancellationToken.ThrowIfCancellationRequested();

        // GEOSEARCH returns the members of the radius ordered by distance (ASC).
        var found = await _database.GeoSearchAsync(
            GeoKey,
            center.Longitude,
            center.Latitude,
            new GeoSearchCircle(radiusMeters, GeoUnit.Meters),
            count: -1,
            demandClosest: true,
            order: Order.Ascending,
            options: GeoRadiusOptions.WithDistance);

        var deliveryPersonIds = found
            .Select(result => result.Member.ToString())
            .Where(member => member.StartsWith(DeliveryPersonPrefix, StringComparison.Ordinal))
            .Select(member => member[DeliveryPersonPrefix.Length..])
            .ToList();

        if (deliveryPersonIds.Count == 0)
        {
            return [];
        }

        // HMGET keeps the order of the requested fields, so the candidates stay nearest first.
        var values = await _database.HashGetAsync(
            AvailabilityKey,
            deliveryPersonIds.Select(id => (RedisValue)id).ToArray());

        var available = new List<DeliveryAvailability>(limit);
        for (var i = 0; i < values.Length && available.Count < limit; i++)
        {
            if (values[i].IsNull)
            {
                continue;
            }

            var availability = JsonSerializer.Deserialize<DeliveryAvailability>(values[i].ToString(), JsonOptions);
            if (availability is { IsAvailable: true, Location: not null })
            {
                available.Add(availability);
            }
        }

        return available;
    }

    /// <inheritdoc />
    public async Task<double?> DistanceAsync(string deliveryPersonId, int stopId, CancellationToken cancellationToken = default)
    {
        Guard.Against.NullOrEmpty(deliveryPersonId);
        cancellationToken.ThrowIfCancellationRequested();

        // Both members live in the same geo set, which is what GEODIST needs.
        return await _database.GeoDistanceAsync(
            GeoKey,
            DeliveryPersonPrefix + deliveryPersonId,
            StopPrefix + stopId.ToString(CultureInfo.InvariantCulture),
            GeoUnit.Meters);
    }

    /// <inheritdoc />
    public async Task SetStopStateAsync(StopOperationalState stop, CancellationToken cancellationToken = default)
    {
        Guard.Against.Null(stop);
        cancellationToken.ThrowIfCancellationRequested();

        var location = stop.Location;
        await ExecuteScriptAsync(
            _setStop,
            [StopsKey, GeoKey],
            [
                stop.StopId.ToString(CultureInfo.InvariantCulture),
                JsonSerializer.Serialize(stop, JsonOptions),
                Coordinate(location?.Longitude),
                Coordinate(location?.Latitude)
            ],
            cancellationToken);
    }

    /// <inheritdoc />
    public async Task<StopOperationalState?> GetStopStateAsync(int stopId, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();

        var value = await _database.HashGetAsync(StopsKey, stopId.ToString(CultureInfo.InvariantCulture));
        return value.IsNull ? null : JsonSerializer.Deserialize<StopOperationalState>(value.ToString(), JsonOptions);
    }

    /// <inheritdoc />
    public async Task<bool> ApplyAsync(OperationalUpdate update, CancellationToken cancellationToken = default)
    {
        Guard.Against.Null(update);
        Guard.Against.NullOrEmpty(update.OperationId);
        cancellationToken.ThrowIfCancellationRequested();

        var availability = update.Availability;
        var stop = update.Stop;
        var result = await ExecuteScriptAsync(
            _apply,
            [AppliedOperationsKey, AvailabilityKey, GeoKey, StopsKey],
            [
                update.OperationId,
                availability.DeliveryPersonId,
                JsonSerializer.Serialize(availability, JsonOptions),
                Coordinate(availability.Location?.Longitude),
                Coordinate(availability.Location?.Latitude),
                stop is null ? string.Empty : stop.StopId.ToString(CultureInfo.InvariantCulture),
                stop is null ? string.Empty : JsonSerializer.Serialize(stop, JsonOptions),
                Coordinate(stop?.Location?.Longitude),
                Coordinate(stop?.Location?.Latitude)
            ],
            cancellationToken);

        return (long)result == 1;
    }

    /// <summary>Empty text tells the script to remove the member from the geo set.</summary>
    private static string Coordinate(double? value) =>
        value?.ToString("R", CultureInfo.InvariantCulture) ?? string.Empty;

    /// <summary>
    /// Runs a script with EVALSHA. If Redis lost the script cache (NOSCRIPT) it is loaded again and
    /// the command is retried once.
    /// </summary>
    private async Task<RedisResult> ExecuteScriptAsync(
        LuaScript script,
        RedisKey[] keys,
        RedisValue[] arguments,
        CancellationToken cancellationToken)
    {
        var sha = await script.GetShaAsync(Server);

        try
        {
            return await _database.ExecuteAsync("EVALSHA", EvalArguments(sha, keys, arguments));
        }
        catch (RedisServerException exception) when (exception.Message.StartsWith("NOSCRIPT", StringComparison.OrdinalIgnoreCase))
        {
            cancellationToken.ThrowIfCancellationRequested();

            sha = await script.ReloadAsync(Server);
            return await _database.ExecuteAsync("EVALSHA", EvalArguments(sha, keys, arguments));
        }
    }

    private IServer Server => _multiplexer.GetServers()[0];

    /// <summary>EVALSHA sha numkeys key... arg...</summary>
    private static object[] EvalArguments(string sha, RedisKey[] keys, RedisValue[] arguments)
    {
        var values = new object[2 + keys.Length + arguments.Length];
        values[0] = sha;
        values[1] = keys.Length;

        for (var i = 0; i < keys.Length; i++)
        {
            values[2 + i] = keys[i].ToString();
        }

        for (var i = 0; i < arguments.Length; i++)
        {
            values[2 + keys.Length + i] = arguments[i];
        }

        return values;
    }

    /// <summary>A Lua script whose SHA is cached until Redis forgets it.</summary>
    private sealed class LuaScript
    {
        private readonly string _source;
        private string? _sha;

        public LuaScript(string source) => _source = source;

        /// <summary>SHA of the script, loading it into Redis the first time.</summary>
        public async Task<string> GetShaAsync(IServer server) => _sha ??= await LoadAsync(server);

        /// <summary>Loads the script again after a NOSCRIPT error.</summary>
        public Task<string> ReloadAsync(IServer server)
        {
            _sha = null;
            return GetShaAsync(server);
        }

        private async Task<string> LoadAsync(IServer server)
        {
            var sha = await server.ScriptLoadAsync(_source);

            // The server returns the raw SHA1; EVALSHA expects its 40-character hexadecimal form.
            return Convert.ToHexString(sha).ToLowerInvariant();
        }
    }
}
