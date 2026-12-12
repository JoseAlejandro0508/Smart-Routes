using Moq;
using NUnit.Framework;
using Shouldly;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Routes.Services;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Domain.Routing;

namespace Smart_Routes.Application.UnitTests.Routes;

/// <summary>The planner delegates the visit order to the sequencing strategy.</summary>
public class RouteItineraryPlannerTests
{
    [Test]
    public async Task TheSequencingStrategyDecidesTheVisitOrderOfLocatedStops()
    {
        var center = new DistributionCenter { X = -82.38, Y = 23.13 };
        var first = new Stop { Id = 1, Address = "A", X = -82.40, Y = 23.10 };
        var second = new Stop { Id = 2, Address = "B", X = -82.30, Y = 23.20 };
        var selected = new[] { Candidate(10, first.Id), Candidate(11, second.Id) };

        var roadNetwork = new Mock<IRoadNetworkService>();
        roadNetwork
            .Setup(r => r.GetMatrixAsync(It.IsAny<IReadOnlyList<GeoPoint>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new RoadMatrix(new double[3, 3], new double[3, 3], "estimated"));

        var sequencer = new Mock<IStopSequencingStrategy>();
        sequencer.Setup(s => s.Sequence(It.IsAny<double[,]>(), true)).Returns([2, 1]);

        var planner = new RouteItineraryPlanner(roadNetwork.Object, sequencer.Object);

        var order = await planner.PlanAsync(center, [first, second], selected, CancellationToken.None);

        order.Select(s => s.Id).ShouldBe([second.Id, first.Id]);
        sequencer.Verify(s => s.Sequence(It.IsAny<double[,]>(), true), Times.Once);
    }

    [Test]
    public async Task StopsWithoutCoordinatesGoLast()
    {
        var center = new DistributionCenter { X = -82.38, Y = 23.13 };
        var located = new Stop { Id = 1, Address = "A", X = -82.40, Y = 23.10 };
        var unlocated = new Stop { Id = 2, Address = "B" };
        var selected = new[] { Candidate(10, located.Id), Candidate(11, unlocated.Id) };

        var roadNetwork = new Mock<IRoadNetworkService>();
        roadNetwork
            .Setup(r => r.GetMatrixAsync(It.IsAny<IReadOnlyList<GeoPoint>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new RoadMatrix(new double[2, 2], new double[2, 2], "estimated"));

        var planner = new RouteItineraryPlanner(roadNetwork.Object, new NearestNeighborTwoOptSequencer());

        var order = await planner.PlanAsync(center, [unlocated, located], selected, CancellationToken.None);

        order.Select(s => s.Id).ShouldBe([located.Id, unlocated.Id]);
    }

    private static RouteCandidate Candidate(int orderId, int stopId) =>
        new(orderId, stopId, 1, 1m, DeliveryType.Parcel, OrderPriority.Medium, DateTimeOffset.UtcNow.AddHours(8));
}
