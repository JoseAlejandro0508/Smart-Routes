namespace Smart_Routes.Domain.Routing;

/// <summary>
/// Default sequencing: nearest-neighbor construction improved with 2-opt.
/// </summary>
/// <remarks>
/// It delegates to <see cref="StopSequencer"/>, the pure algorithm. Being a strategy, a route can
/// use another heuristic (for example, one that respects time windows) without touching the
/// generator.
/// </remarks>
public sealed class NearestNeighborTwoOptSequencer : IStopSequencingStrategy
{
    /// <inheritdoc />
    public IReadOnlyList<int> Sequence(double[,] cost, bool returnToStart) =>
        StopSequencer.Sequence(cost, returnToStart);
}
