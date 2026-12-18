using Smart_Routes.Infrastructure.Data;
using Smart_Routes.Web.DataProtection;
using Scalar.AspNetCore;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.DataProtection.KeyManagement;
using Microsoft.AspNetCore.HttpOverrides;

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.
builder.AddServiceDefaults();

// DataProtection: si se define DATA_PROTECTION_MASTER_KEY en Render, las claves de
// protección se cifran con ella y sobreviven a un redeploy (sin ella, se generan
// de nuevo en cada contenedor e invalidan cookies/sesiones).
var dataProtectionMasterKey = builder.Configuration["DATA_PROTECTION_MASTER_KEY"];
builder.Services.AddDataProtection()
    .SetApplicationName("SmartRoutes")
    .SetDefaultKeyLifetime(TimeSpan.FromDays(90));

if (!string.IsNullOrWhiteSpace(dataProtectionMasterKey))
{
    builder.Services.Configure<KeyManagementOptions>(options =>
        options.XmlEncryptor = new EnvironmentVariableXmlEncryptor());
}

builder.AddKeyVaultIfConfigured();
builder.AddApplicationServices();
builder.AddInfrastructureServices();
builder.AddWebServices();

var app = builder.Build();

// Render terminates TLS and forwards the request over HTTP, so the original scheme
// arrives in X-Forwarded-Proto. Without trusting it, UseHttpsRedirection would loop
// and the refresh cookie would not be marked Secure.
if (!app.Environment.IsDevelopment())
{
    var forwardedHeaders = new ForwardedHeadersOptions
    {
        ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto
    };
    forwardedHeaders.KnownIPNetworks.Clear();
    forwardedHeaders.KnownProxies.Clear();
    app.UseForwardedHeaders(forwardedHeaders);
}

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    await app.InitialiseDatabaseAsync();
}
else
{
    app.UseHttpsRedirection();
    // The default HSTS value is 30 days. You may want to change this for production scenarios, see https://aka.ms/aspnetcore-hsts.
    app.UseHsts();

    // Containers have no developer machine to run `dotnet ef database update`: the flag applies
    // the pending migrations and seeds the demo data on startup (Render sets it).
    if (app.Configuration.GetValue<bool>("Database:MigrateOnStartup"))
    {
        await app.InitialiseDatabaseAsync();
    }
}


// The refresh cookie (R-13) travels with credentials, so the frontend origins are listed explicitly.
var allowedOrigins = app.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
    ?? ["http://localhost:5173", "http://127.0.0.1:5173"];

app.UseCors(builder =>
    builder.AllowAnyMethod()
        .AllowAnyHeader()
        .WithExposedHeaders("X-Total-Count", "X-Page-Number", "X-Page-Size")
        .AllowCredentials()
        .WithOrigins(allowedOrigins));

// R-13: applies the rate limiting policies declared by the auth endpoints.
app.UseRateLimiter();

app.UseFileServer();

app.MapOpenApi();
app.MapScalarApiReference();

app.UseExceptionHandler(options => { });

app.UseAuthentication();
app.UseAuthorization();

app.MapDefaultEndpoints();
app.MapEndpoints(typeof(Program).Assembly);

app.MapFallbackToFile("index.html");

app.Run();
