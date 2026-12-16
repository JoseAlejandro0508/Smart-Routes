using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Infrastructure.Data;
using Smart_Routes.Infrastructure.Data.Interceptors;
using Smart_Routes.Infrastructure.Data.Repositories;
using Smart_Routes.Infrastructure.Identity;
using Smart_Routes.Infrastructure.Maps;
using Smart_Routes.Infrastructure.Operations;
using Smart_Routes.Infrastructure.Outbox;
using Smart_Routes.Infrastructure.Graph;
using Microsoft.Extensions.Http.Resilience;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Npgsql;
using StackExchange.Redis;

namespace Microsoft.Extensions.DependencyInjection;

public static class DependencyInjection
{
    public static void AddInfrastructureServices(this IHostApplicationBuilder builder)
    {
        // Algunas nubes (Render, Azure App Service) no entregan env vars con guiones en el
        // nombre, así que producción define DefaultConnection y local/Aspire usa el nombre
        // del recurso (smart-routes-db).
        var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
            ?? builder.Configuration.GetConnectionString(Services.Database);
        Guard.Against.Null(connectionString, message: $"Connection string 'DefaultConnection' or '{Services.Database}' not found.");
        connectionString = NormalizePostgresConnectionString(connectionString);

        builder.Services.AddScoped<ISaveChangesInterceptor, AuditableEntityInterceptor>();
        builder.Services.AddScoped<ISaveChangesInterceptor, DispatchDomainEventsInterceptor>();

        builder.Services.AddDbContext<ApplicationDbContext>((sp, options) =>
        {
            options.AddInterceptors(sp.GetServices<ISaveChangesInterceptor>());
            options.UseNpgsql(connectionString);
            options.ConfigureWarnings(warnings => warnings.Ignore(RelationalEventId.PendingModelChangesWarning));
        });

        builder.EnrichNpgsqlDbContext<ApplicationDbContext>();

        builder.Services.AddScoped<IApplicationDbContext>(provider => provider.GetRequiredService<ApplicationDbContext>());
        builder.Services.AddScoped<IOrderRepository, OrderRepository>();

        // Concurrency control for the multi-table rules (issues #9, #11, #14-#18): one transaction
        // per use case and row locks taken in ascending primary-key order.
        builder.Services.AddScoped<ITransactionRunner, TransactionRunner>();
        builder.Services.AddScoped<IRowLock, PessimisticRowLock>();

        // Transient operational state (issue #19): Redis behind the port when a connection string
        // is configured (Aspire provides it), in-memory otherwise so the app runs without Redis.
        var operationalStateOptions = builder.Configuration
            .GetSection(RedisOperationalStateOptions.SectionName)
            .Get<RedisOperationalStateOptions>() ?? new RedisOperationalStateOptions();
        builder.Services.AddSingleton(operationalStateOptions);

        var redisConnection = builder.Configuration.GetConnectionString(Services.Redis);
        if (!string.IsNullOrWhiteSpace(redisConnection))
        {
            builder.Services.AddSingleton<IConnectionMultiplexer>(_ =>
            {
                var redisOptions = ConfigurationOptions.Parse(redisConnection);
                redisOptions.AbortOnConnectFail = false;
                return ConnectionMultiplexer.Connect(redisOptions);
            });
            builder.Services.AddSingleton<IOperationalStateStore, RedisOperationalStateStore>();
        }
        else
        {
            builder.Services.AddSingleton<IOperationalStateStore, InMemoryOperationalStateStore>();
        }

        // Transactional outbox (issue #19): rows are written in the business transaction and
        // applied to the operational store by an idempotent worker.
        var outboxOptions = builder.Configuration
            .GetSection(OutboxOptions.SectionName)
            .Get<OutboxOptions>() ?? new OutboxOptions();
        builder.Services.AddSingleton(outboxOptions);
        builder.Services.AddScoped<IOutboxWriter, OutboxWriter>();
        builder.Services.AddScoped<OutboxDispatcher>();
        builder.Services.AddHostedService<OutboxProcessor>();

        // Zone network graph (RNF-03): in-memory engine now, replaceable by Neo4j behind the same port.
        builder.Services.AddSingleton<IZoneGraphService, InMemoryZoneGraphService>();

        builder.Services.AddScoped<ApplicationDbContextInitialiser>();

        AddMapServices(builder);

        builder.Services.AddAuthentication(options =>
            {
                options.DefaultScheme = IdentityConstants.ApplicationScheme;
                options.DefaultSignInScheme = IdentityConstants.ExternalScheme;
            })
            .AddIdentityCookies();

        builder.Services.AddAuthorizationBuilder();

        builder.Services
            .AddIdentityCore<ApplicationUser>(options => options.User.RequireUniqueEmail = true)
            .AddRoles<IdentityRole>()
            .AddEntityFrameworkStores<ApplicationDbContext>()
            .AddSignInManager()
            .AddDefaultTokenProviders()
            .AddApiEndpoints();

        builder.Services.AddSingleton(TimeProvider.System);
        builder.Services.AddTransient<IIdentityService, IdentityService>();
    }

    /// <summary>
    /// Accepts the URI form of a PostgreSQL connection string (postgres://user:pass@host:port/db,
    /// the format cloud providers such as Render or Heroku hand out) and converts it to the
    /// keyword/value form Npgsql expects. Anything else is returned untouched.
    /// </summary>
    private static string NormalizePostgresConnectionString(string connectionString)
    {
        if (!connectionString.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase)
            && !connectionString.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
        {
            return connectionString;
        }

        var uri = new Uri(connectionString);
        var userInfo = uri.UserInfo.Split(':', 2);
        var options = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.Port > 0 ? uri.Port : 5432,
            Database = Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/')),
            Username = Uri.UnescapeDataString(userInfo[0]),
            Password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : string.Empty,
        };

        // Query options such as ?sslmode=require (external connections on Render require TLS).
        foreach (var pair in uri.Query.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries))
        {
            var parts = pair.Split('=', 2);
            if (parts.Length == 2 && string.Equals(parts[0], "sslmode", StringComparison.OrdinalIgnoreCase))
            {
                options.SslMode = Enum.Parse<SslMode>(Uri.UnescapeDataString(parts[1]), ignoreCase: true);
            }
        }

        return options.ConnectionString;
    }

    /// <summary>
    /// Registers the OpenStreetMap services: OSRM for the road network and Nominatim for geocoding.
    /// </summary>
    private static void AddMapServices(IHostApplicationBuilder builder)
    {
        var section = builder.Configuration.GetSection(MapServicesOptions.SectionName);
        builder.Services.Configure<MapServicesOptions>(section);
        var options = section.Get<MapServicesOptions>() ?? new MapServicesOptions();

        builder.Services.AddMemoryCache();

        builder.Services.AddHttpClient<IRoadNetworkService, OsrmRoadNetworkService>(OsrmClient, client => ConfigureMapClient(client, options));
        builder.Services.AddHttpClient<IGeocodingService, NominatimGeocodingService>(NominatimClient, client => ConfigureMapClient(client, options));

        // ServiceDefaults adds a standard resilience handler to every HttpClient, with a 10 s attempt timeout.
        // The public OSRM server can take longer than that, so these clients get their own limits.
        foreach (var clientName in new[] { OsrmClient, NominatimClient })
        {
            builder.Services.Configure<HttpStandardResilienceOptions>($"{clientName}-standard", resilience =>
            {
                resilience.AttemptTimeout.Timeout = TimeSpan.FromSeconds(options.TimeoutSeconds);
                resilience.TotalRequestTimeout.Timeout = TimeSpan.FromSeconds(options.TimeoutSeconds * 2 + 5);
                resilience.CircuitBreaker.SamplingDuration = TimeSpan.FromSeconds(options.TimeoutSeconds * 2 + 5);
                resilience.Retry.MaxRetryAttempts = 1;
            });
        }
    }

    private const string OsrmClient = "osrm";
    private const string NominatimClient = "nominatim";

    private static void ConfigureMapClient(HttpClient client, MapServicesOptions options)
    {
        client.Timeout = TimeSpan.FromSeconds(options.TimeoutSeconds * 2 + 10);
        client.DefaultRequestHeaders.UserAgent.ParseAdd(options.UserAgent);
        client.DefaultRequestHeaders.Accept.ParseAdd("application/json");
    }
}
