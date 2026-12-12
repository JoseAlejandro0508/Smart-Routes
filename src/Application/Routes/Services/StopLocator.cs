using Microsoft.Extensions.Logging;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Domain.Entities;

namespace Smart_Routes.Application.Routes.Services;

/// <summary>
/// Fills the coordinates of the stops that do not have them yet by geocoding their address.
/// A stop that cannot be located keeps its null coordinates and is logged.
/// </summary>
public sealed class StopLocator
{
    private readonly IGeocodingService _geocoding;
    private readonly ILogger<StopLocator> _logger;

    /// <summary>Creates the locator.</summary>
    /// <param name="geocoding">Geocoding service.</param>
    /// <param name="logger">Logger.</param>
    public StopLocator(IGeocodingService geocoding, ILogger<StopLocator> logger)
    {
        _geocoding = geocoding;
        _logger = logger;
    }

    /// <summary>Locates the given stops on the map, in place.</summary>
    /// <param name="stops">Stops to locate; the ones with coordinates are left untouched.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    public async Task LocateAsync(IEnumerable<Stop> stops, CancellationToken cancellationToken)
    {
        foreach (var stop in stops.Where(s => s.X is null || s.Y is null))
        {
            var point = await _geocoding.GeocodeAsync(stop.Address, cancellationToken);
            if (point is null)
            {
                _logger.LogWarning("Stop {StopId} ({Address}) could not be located on the map.", stop.Id, stop.Address);
                continue;
            }

            stop.X = point.Value.Longitude;
            stop.Y = point.Value.Latitude;
        }
    }
}
