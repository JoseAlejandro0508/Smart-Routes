using Aspire.Hosting.ApplicationModel.Docker;
using Smart_Routes.Shared;

var builder = DistributedApplication.CreateBuilder(args);

// Deployment target: docker-compose (demo en VPS por IP, sin Azure).
// En publish mode, todos los recursos se serializan como servicios de compose.
builder.AddDockerComposeEnvironment("compose-env");

// SQL como contenedor plano: AddAzureSqlServer publicaría Azure SQL real,
// que el publisher de compose no puede emitir. Localmente sigue siendo el
// mismo contenedor persistente (mismo nombre de recurso => mismo hash).
var databaseServer = builder
    .AddSqlServer(Services.DatabaseServer)
    .WithDataVolume()
    .WithLifetime(ContainerLifetime.Persistent)
    .AddDatabase(Services.Database);

// Operational state (issue #19): delivery availability and stop status live here, not in SQL.
var redis = builder.AddRedis(Services.Redis);

var web = builder.AddProject<Projects.Web>(Services.WebApi)
    .WithReference(databaseServer)
    .WaitFor(databaseServer)
    .WithReference(redis)
    .WaitFor(redis)
    .WithExternalHttpEndpoints()
    .WithAspNetCoreEnvironment()
    .WithUrlForEndpoint("http", url =>
    {
        url.DisplayText = "Scalar API Reference";
        url.Url = "/scalar";
    });

if (builder.ExecutionContext.IsRunMode)
{
    builder.AddJavaScriptApp(Services.WebFrontend, "../../frontend")
        .WithRunScript("dev")
        .WithReference(web)
        .WaitFor(web)
        // Puerto fijo: la app vive en localhost:5173 y el proxy de Vite apunta al API.
        .WithHttpEndpoint(port: 5173, env: "PORT")
        .WithExternalHttpEndpoints();
}
else
{
    // Demo por IP sin TLS: en Development la Web aplica migraciones+seed al
    // arrancar (Program.cs de la Web solo inicializa en Development) y no
    // fuerza la redirección HTTPS que rompería el acceso por HTTP.
    // Para un despliegue real: migrar como paso del deploy y servir detrás de TLS.
    // (WithAspNetCoreEnvironment() es parameterless: copia el entorno del AppHost,
    // que en publish es Production; por eso el override explícito va con WithEnvironment.)
    web.WithEnvironment("ASPNETCORE_ENVIRONMENT", "Development");

    // Publish mode: el SPA compila a estáticos y nginx los sirve, proxyando
    // /api, /openapi y /scalar al webapi — el mismo contrato que el proxy de
    // Vite en dev (vite.config.ts), así el axios relativo funciona igual.
    builder.AddDockerfileBuilder(Services.WebFrontend, "../../frontend", context =>
    {
        var build = context.Builder.From("node:22-alpine", "build");
        build.WorkDir("/app")
            .Copy("package*.json", "./")
            .Run("npm ci")
            .Copy(".", ".")
            .Run("npm run build");

        var runtime = context.Builder.From("nginx:alpine", "runtime");
        runtime.Copy("nginx.conf.template", "/etc/nginx/templates/default.conf.template")
            .CopyFrom("build", "/app/dist", "/usr/share/nginx/html")
            .Expose(80);

        return Task.CompletedTask;
    }, stage: "runtime")
    .WithReference(web)
    .WaitFor(web)
    .WithHttpEndpoint(port: 80, targetPort: 80)
    .WithExternalHttpEndpoints();
}

builder.Build().Run();
