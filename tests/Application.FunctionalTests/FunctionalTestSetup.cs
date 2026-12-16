using Microsoft.Extensions.DependencyInjection;

namespace Smart_Routes.Application.FunctionalTests;

[SetUpFixture]
public class FunctionalTestSetup
{
    internal static IServiceScopeFactory ScopeFactory { get; private set; } = null!;
    internal static DatabaseResetter? DbResetter { get; private set; }
    internal static string ConnectionString { get; private set; } = null!;

    private static WebApiFactory? _factory;
    private static DistributedApplication? _app;

    [OneTimeSetUp]
    public async Task OneTimeSetUp()
    {
        // Escape hatch: when a PostgreSQL connection string is provided, the tests use it
        // directly instead of starting the Aspire TestAppHost (useful when DCP cannot run,
        // for example on a CI machine without the Aspire container runtime).
        var providedConnectionString = Environment.GetEnvironmentVariable("SMART_ROUTES_TEST_DB");

        if (!string.IsNullOrWhiteSpace(providedConnectionString))
        {
            ConnectionString = providedConnectionString;
            _factory = new WebApiFactory(ConnectionString);
            ScopeFactory = _factory.Services.GetRequiredService<IServiceScopeFactory>();
            DbResetter = await DatabaseResetter.CreateAsync(ConnectionString);
            return;
        }

        // SQL Server needs around 80 seconds to accept connections on a cold start (it upgrades
        // msdb on first boot), so the original 60-second budget aborted before it was healthy.
        var cts = new CancellationTokenSource(TimeSpan.FromMinutes(4));
        var cancellationToken = cts.Token;

        var builder = await DistributedApplicationTestingBuilder
            .CreateAsync<Projects.TestAppHost>(
                args: [],
                configureBuilder: (options, _) =>
                {
                    options.DisableDashboard = true;
                });

        builder.Configuration["ASPIRE_ALLOW_UNSECURED_TRANSPORT"] = "true";

        _app = await builder
            .BuildAsync(cancellationToken)
            .WaitAsync(cancellationToken);

        await _app
            .StartAsync(cancellationToken)
            .WaitAsync(cancellationToken);

        await _app.ResourceNotifications.WaitForResourceHealthyAsync(
            Services.Database, cancellationToken);

        var connectionString = (await _app.GetConnectionStringAsync(Services.Database))!;
        ConnectionString = connectionString;

        _factory = new WebApiFactory(connectionString);
        ScopeFactory = _factory.Services.GetRequiredService<IServiceScopeFactory>();
        DbResetter = await DatabaseResetter.CreateAsync(connectionString);
    }

    [OneTimeTearDown]
    public async Task OneTimeTearDown()
    {
        if (DbResetter is not null) await DbResetter.DisposeAsync();
        if (_app is not null) await _app.DisposeAsync();
        if (_factory is not null) await _factory.DisposeAsync();
    }
}
