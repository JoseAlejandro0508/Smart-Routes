using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using NUnit.Framework;
using Shouldly;
using Smart_Routes.Application.Common.Exceptions;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Routes.Services;
using Smart_Routes.Application.UnitTests.Common;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Domain.Routing;
using Smart_Routes.Domain.Services;
using Smart_Routes.Infrastructure.Data;
using static Smart_Routes.Application.UnitTests.Deliveries.DeliveryTestData;

namespace Smart_Routes.Application.UnitTests.Routes;

/// <summary>A rescheduled order goes into a later route and keeps its history in the old one (RF-15).</summary>
public class RouteGeneratorReschedulingTests
{
    private const int NewRoute = 10;

    private ApplicationDbContext _context = null!;

    [SetUp]
    public void SetUp()
    {
        _context = CreateContext();
        _context.CenterZones.Add(new CenterZone { DistributionCenterId = 1, ZoneId = 1 });
        _context.Routes.Add(new Route
        {
            Id = NewRoute,
            // After the deadline of the order, which is today.
            ScheduledDate = Now.AddDays(2),
            GeneratorCoordinatorId = Ana,
            DistributionCenterId = 1,
            DeliveryPersonId = Marco,
            BalanceCriterionId = 1
        });
        _context.SaveChanges();
    }

    [TearDown]
    public void TearDown() => _context.Dispose();

    [TestCase(true)]
    [TestCase(false)]
    public async Task RescheduledOrderEntersALaterRoute(bool withFailedDelivery)
    {
        if (withFailedDelivery)
        {
            AddDelivery(_context, DeliveryResult.Failed);
        }

        AddRescheduling(_context, ReschedulingStatus.Resolved, Now.AddHours(-1));
        await SetPending();

        await Generate();

        var routes = await _context.RouteOrders.Where(ro => ro.OrderId == FirstOrder).Select(ro => ro.RouteId).ToListAsync();
        routes.ShouldBe([MarcoRoute, NewRoute], ignoreOrder: true);
    }

    [Test]
    public async Task OrderWithAnUnresolvedRequestStaysInItsRoute()
    {
        AddRescheduling(_context, ReschedulingStatus.Pending, Now.AddHours(-1));

        await Should.ThrowAsync<ValidationException>(Generate);
    }

    private async Task SetPending()
    {
        (await _context.Orders.SingleAsync(o => o.Id == FirstOrder)).Status = OrderStatus.Pending;
        await _context.SaveChangesAsync();
        _context.ChangeTracker.Clear();
    }

    private Task Generate()
    {
        var selector = new RouteOrderSelector(new RouteBalanceParameterEvaluator(new RouteBalanceMetricCalculator(
            [new OrderCountStrategy(), new DeliveryTypeProportionStrategy(), new ZoneCountStrategy(), new TotalWeightStrategy(), new StopCountStrategy()])));

        // The stops have no coordinates and are not found, so the road network is not used.
        return new RouteGenerator(
            _context,
            selector,
            new RouteCandidateLoader(_context),
            new StopLocator(Mock.Of<IGeocodingService>(), NullLogger<StopLocator>.Instance),
            new RouteItineraryPlanner(Mock.Of<IRoadNetworkService>(), new NearestNeighborTwoOptSequencer()),
            new NoOpRowLock(),
            NullLogger<RouteGenerator>.Instance)
            .GenerateAsync(NewRoute, CancellationToken.None);
    }
}
