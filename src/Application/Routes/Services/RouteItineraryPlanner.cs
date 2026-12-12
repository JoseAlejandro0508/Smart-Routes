using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Routing;

namespace Smart_Routes.Application.Routes.Services;

/// <summary>
/// Decides the visit order of the stops of a route.
/// </summary>
/// <remarks>
/// Located stops are ordered by road cost with the injected <see cref="IStopSequencingStrategy"/>,
/// starting (and ending, when the center has coordinates) at the distribution center. Stops that
/// could not be located go at the end, most urgent first.
/// </remarks>
public sealed class RouteItineraryPlanner
{
    private readonly IRoadNetworkService _roadNetwork;
    private readonly IStopSequencingStrategy _sequencer;

    /// <summary>Creates the planner.</summary>
    /// <param name="roadNetwork">Road network used for the cost matrix.</param>
    /// <param name="sequencer">Strategy that decides the visit order.</param>
    public RouteItineraryPlanner(IRoadNetworkService roadNetwork, IStopSequencingStrategy sequencer)
    {
        _roadNetwork = roadNetwork;
        _sequencer = sequencer;
    }

    /// <summary>Orders the stops of a route.</summary>
    /// <param name="center">Distribution center the route starts from.</param>
    /// <param name="stops">Stops of the selected orders.</param>
    /// <param name="selected">Selected orders, used to rank stops without coordinates.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The stops in visiting order.</returns>
    public async Task<List<Stop>> PlanAsync(
        DistributionCenter center,
        IReadOnlyCollection<Stop> stops,
        IReadOnlyCollection<RouteCandidate> selected,
        CancellationToken cancellationToken)
    {
        var located = stops.Where(s => s.X is not null && s.Y is not null).ToList();

        // Stops that could not be located go at the end, most urgent first.
        var unlocated = stops
            .Except(located)
            .OrderByDescending(s => selected.Where(c => c.StopId == s.Id).Max(c => c.Priority))
            .ThenBy(s => s.Id)
            .ToList();

        if (located.Count == 0)
        {
            return unlocated;
        }

        var depot = GeoPoint.From(center.X, center.Y);
        var startsAtDepot = depot is not null;

        // Without coordinates for the center, the route starts at the stop of the most urgent order.
        if (!startsAtDepot)
        {
            var first = located
                .OrderByDescending(s => selected.Where(c => c.StopId == s.Id).Max(c => c.Priority))
                .ThenBy(s => selected.Where(c => c.StopId == s.Id).Min(c => c.DeadlineAt))
                .First();
            located.Remove(first);
            located.Insert(0, first);
        }

        var points = new List<GeoPoint>();
        if (startsAtDepot)
        {
            points.Add(depot!.Value);
        }

        points.AddRange(located.Select(s => new GeoPoint(s.X!.Value, s.Y!.Value)));

        var matrix = await _roadNetwork.GetMatrixAsync(points, cancellationToken);
        var order = _sequencer.Sequence(matrix.DistancesMeters, returnToStart: startsAtDepot);

        var sequenced = new List<Stop>();
        if (startsAtDepot)
        {
            sequenced.AddRange(order.Select(index => located[index - 1]));
        }
        else
        {
            sequenced.Add(located[0]);
            sequenced.AddRange(order.Select(index => located[index]));
        }

        sequenced.AddRange(unlocated);
        return sequenced;
    }
}
