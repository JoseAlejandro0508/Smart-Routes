using NUnit.Framework;
using Shouldly;
using Smart_Routes.Domain.Graph;

namespace Smart_Routes.Domain.UnitTests.Graph;

public class ZoneGraphTests
{
    [Test]
    public void UpsertingAConnectionAddsBothZones()
    {
        var graph = new ZoneGraph();

        graph.UpsertConnection(new ZoneConnection(1, 2, 10, 1));

        graph.ContainsZone(1).ShouldBeTrue();
        graph.ContainsZone(2).ShouldBeTrue();
        graph.HasConnection(1, 2).ShouldBeTrue();
        graph.Weight(1, 2, GraphWeight.Distance).ShouldBe(10);
        graph.Weight(1, 2, GraphWeight.Duration).ShouldBe(1);
    }

    [Test]
    public void UpsertReplacesTheConnection()
    {
        var graph = new ZoneGraph();
        graph.UpsertConnection(new ZoneConnection(1, 2, 10, 1));

        graph.UpsertConnection(new ZoneConnection(1, 2, 5, 0.5));

        graph.GetConnections(1).Count.ShouldBe(1);
        graph.Weight(1, 2, GraphWeight.Distance).ShouldBe(5);
    }

    [Test]
    public void RemovingAZoneRemovesItsConnections()
    {
        var graph = new ZoneGraph();
        graph.UpsertConnection(new ZoneConnection(1, 2, 1, 1));
        graph.UpsertConnection(new ZoneConnection(3, 2, 1, 1));
        graph.UpsertConnection(new ZoneConnection(2, 4, 1, 1));

        graph.RemoveZone(2).ShouldBeTrue();

        graph.ContainsZone(2).ShouldBeFalse();
        graph.HasConnection(1, 2).ShouldBeFalse();
        graph.HasConnection(3, 2).ShouldBeFalse();
        graph.HasConnection(2, 4).ShouldBeFalse();
        graph.GetConnections(1).ShouldBeEmpty();
    }

    [Test]
    public void RemovingAMissingConnectionReturnsFalse()
    {
        var graph = new ZoneGraph();

        graph.RemoveConnection(1, 2).ShouldBeFalse();
    }

    [Test]
    public void NonPositiveWeightsAreRejected()
    {
        var graph = new ZoneGraph();

        Should.Throw<ArgumentException>(() => graph.UpsertConnection(new ZoneConnection(1, 2, 0, 1)));
        Should.Throw<ArgumentException>(() => graph.UpsertConnection(new ZoneConnection(1, 2, 1, -1)));
    }
}
