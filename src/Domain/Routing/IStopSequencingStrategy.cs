namespace Smart_Routes.Domain.Routing;

/// <summary>Decides the visiting order of the stops of a route on a weighted graph.</summary>
public interface IStopSequencingStrategy
{
    /// <summary>Computes a low-cost visiting order for nodes 1..n-1, starting from node 0.</summary>
    /// <param name="cost">Square cost matrix, indexed [from, to].</param>
    /// <param name="returnToStart">Whether the vehicle goes back to node 0 at the end.</param>
    /// <returns>The node indexes in visiting order, without node 0.</returns>
    IReadOnlyList<int> Sequence(double[,] cost, bool returnToStart);
}
