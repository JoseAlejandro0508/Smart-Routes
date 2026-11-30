using SmartRoute.Application.Interfaces;
using SmartRoute.Application.Services;
using SmartRoute.Infrastructure.Graph;

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.
// Learn more about configuring OpenAPI at https://aka.ms/aspnet/openapi
builder.Services.AddOpenApi();


// ... (lo que ya tengas: AddControllers, AddEndpointsApiExplorer, AddSwaggerGen, etc.)

// Repositorio del grafo (singleton: vive mientras la app esté arriba)
builder.Services.AddSingleton<IGrafoZonasRepository>(_ =>
    new JsonGrafoZonasRepository(
        Path.Combine(builder.Environment.ContentRootPath, "App_Data", "grafos")));

// Servicio del grafo
builder.Services.AddScoped<GrafoService>();
var app = builder.Build();

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseHttpsRedirection();

var summaries = new[]
{
    "Freezing", "Bracing", "Chilly", "Cool", "Mild", "Warm", "Balmy", "Hot", "Sweltering", "Scorching"
};

app.MapGet("/weatherforecast", () =>
{
    var forecast =  Enumerable.Range(1, 5).Select(index =>
        new WeatherForecast
        (
            DateOnly.FromDateTime(DateTime.Now.AddDays(index)),
            Random.Shared.Next(-20, 55),
            summaries[Random.Shared.Next(summaries.Length)]
        ))
        .ToArray();
    return forecast;
})
.WithName("GetWeatherForecast");

app.Run();

record WeatherForecast(DateOnly Date, int TemperatureC, string? Summary)
{
    public int TemperatureF => 32 + (int)(TemperatureC / 0.5556);
}
