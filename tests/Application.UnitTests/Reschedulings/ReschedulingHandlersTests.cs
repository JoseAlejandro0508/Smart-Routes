using Ardalis.GuardClauses;
using Microsoft.EntityFrameworkCore;
using Moq;
using NUnit.Framework;
using Shouldly;
using Smart_Routes.Application.Common.Exceptions;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Reschedulings;
using Smart_Routes.Application.Reschedulings.Commands.CreateRescheduling;
using Smart_Routes.Application.Reschedulings.Commands.ResolveRescheduling;
using Smart_Routes.Application.Reschedulings.Queries.GetReschedulings;
using Smart_Routes.Application.UnitTests.Common;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Infrastructure.Data;
using static Smart_Routes.Application.UnitTests.Deliveries.DeliveryTestData;

namespace Smart_Routes.Application.UnitTests.Reschedulings;

public class ReschedulingHandlersTests
{
    // Authorized only in the other center.
    private const string Pedro = "pedro";

    private ApplicationDbContext _context = null!;
    private IIdentityService _identity = null!;
    private TimeProvider _clock = null!;

    [SetUp]
    public void SetUp()
    {
        _context = CreateContext();
        _context.CoordinatorCenters.Add(new CoordinatorCenter { CoordinatorId = Pedro, DistributionCenterId = 2 });
        _context.SaveChanges();

        var identity = new Mock<IIdentityService>();
        identity.Setup(i => i.GetFullNamesAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Dictionary<string, string> { [Ana] = "Ana Demo" });
        _identity = identity.Object;

        var clock = new Mock<TimeProvider>();
        clock.Setup(c => c.GetUtcNow()).Returns(Now);
        _clock = clock.Object;
    }

    [TearDown]
    public void TearDown() => _context.Dispose();

    [Test]
    public async Task RequestIsSavedAsPendingWithTheCoordinatorName()
    {
        var result = await Create(Request());

        result.Status.ShouldBe(ReschedulingStatus.Pending);
        result.RequestDate.ShouldBe(Now);
        result.ResolverCoordinatorName.ShouldBe("Ana Demo");
        result.ManualResult.ShouldBeNull();
        (await OrderStatus()).ShouldBe(Domain.Enums.OrderStatus.InRoute);
    }

    [Test]
    public async Task RequestIsAllowedAfterAFailedDeliveryButNotAfterASuccessfulOne()
    {
        AddDelivery(_context, DeliveryResult.Failed);
        await Create(Request());

        using var other = CreateContext();
        AddDelivery(other, DeliveryResult.Successful);
        await Should.ThrowAsync<ValidationException>(() => Create(Request(), other));
    }

    [Test]
    public async Task SecondRequestForTheSameOrderIsAConflict()
    {
        await Create(Request());

        await Should.ThrowAsync<ConflictException>(() => Create(Request()));
    }

    [Test]
    public async Task RouteOfAnotherDeliveryPersonIsForbidden()
    {
        await Should.ThrowAsync<ForbiddenAccessException>(() => Create(Request() with { RouteId = LuisRoute, OrderId = LuisOrder }));
    }

    [Test]
    public async Task OrderOutsideTheRouteIsNotFound()
    {
        await Should.ThrowAsync<NotFoundException>(() => Create(Request() with { OrderId = LuisOrder }));
    }

    [Test]
    public async Task CoordinatorOfAnotherCenterIsRejected()
    {
        await Should.ThrowAsync<ValidationException>(() => Create(Request() with { ResolverCoordinatorId = Pedro }));
    }

    [Test]
    public async Task RouteThatIsNotApprovedIsRejected()
    {
        AddReview(_context, MarcoRoute, ReviewDecision.Rejected, Now.AddHours(-1));

        await Should.ThrowAsync<ValidationException>(() => Create(Request()));
    }

    [TestCase(ManualResolution.Reassigned, Domain.Enums.OrderStatus.Pending)]
    [TestCase(ManualResolution.Rescheduled, Domain.Enums.OrderStatus.Pending)]
    [TestCase(ManualResolution.ReturnedToWarehouse, Domain.Enums.OrderStatus.Returned)]
    public async Task ResolutionClosesTheRequestAndUpdatesTheOrder(ManualResolution manualResult, OrderStatus expected)
    {
        AddDelivery(_context, DeliveryResult.Failed);
        var id = AddRescheduling(_context, ReschedulingStatus.Pending, Now.AddHours(-1));

        var result = await Resolve(id, manualResult);

        result.Status.ShouldBe(ReschedulingStatus.Resolved);
        result.ManualResult.ShouldBe(manualResult);
        result.ResolutionDate.ShouldBe(Now);
        (await OrderStatus()).ShouldBe(expected);

        // The history of the old route is still there.
        (await _context.RouteOrders.AnyAsync(ro => ro.RouteId == MarcoRoute && ro.OrderId == FirstOrder)).ShouldBeTrue();
        (await _context.DeliveryRecords.CountAsync()).ShouldBe(1);
    }

    [Test]
    public async Task OnlyTheChosenCoordinatorResolves()
    {
        var id = AddRescheduling(_context, ReschedulingStatus.Pending, Now.AddHours(-1));

        await Should.ThrowAsync<ForbiddenAccessException>(() => Resolve(id, ManualResolution.Rescheduled, Pedro));
    }

    [Test]
    public async Task ResolvedRequestCannotBeResolvedAgain()
    {
        var id = AddRescheduling(_context, ReschedulingStatus.Resolved, Now.AddHours(-1));

        await Should.ThrowAsync<ConflictException>(() => Resolve(id, ManualResolution.ReturnedToWarehouse));
    }

    [Test]
    public async Task ResolutionDoesNotTouchAnOrderThatIsAlreadyInALaterRoute()
    {
        var id = AddRescheduling(_context, ReschedulingStatus.Pending, Now.AddHours(-1));
        _context.RouteOrders.Add(new RouteOrder { RouteId = LuisRoute, OrderId = FirstOrder });
        await _context.SaveChangesAsync();

        await Resolve(id, ManualResolution.ReturnedToWarehouse);

        (await OrderStatus()).ShouldBe(Domain.Enums.OrderStatus.InRoute);
    }

    [TestCase(Marco, Roles.DeliveryPerson, 1)]
    [TestCase(Luis, Roles.DeliveryPerson, 0)]
    [TestCase(Ana, Roles.LogisticsCoordinator, 1)]
    [TestCase(Pedro, Roles.LogisticsCoordinator, 0)]
    [TestCase("sofia", Roles.OperationsSupervisor, 1)]
    public async Task ListIsLimitedByTheRole(string userId, string role, int expected)
    {
        AddRescheduling(_context, ReschedulingStatus.Pending, Now.AddHours(-1));

        var list = await new GetReschedulingsQueryHandler(_context, UserWith(userId, role), _identity)
            .Handle(new GetReschedulingsQuery(), CancellationToken.None);

        list.Count.ShouldBe(expected);
    }

    [Test]
    public void ValidatorsRequireTheReasonTheCoordinatorAndTheResult()
    {
        var create = new CreateReschedulingCommandValidator();
        create.Validate(Request()).IsValid.ShouldBeTrue();
        create.Validate(Request() with { Reason = "  " }).IsValid.ShouldBeFalse();
        create.Validate(Request() with { ResolverCoordinatorId = "" }).IsValid.ShouldBeFalse();

        var resolve = new ResolveReschedulingCommandValidator();
        resolve.Validate(new ResolveReschedulingCommand { Id = 1, ManualResult = ManualResolution.Reassigned }).IsValid.ShouldBeTrue();
        resolve.Validate(new ResolveReschedulingCommand { Id = 1 }).IsValid.ShouldBeFalse();
    }

    private static CreateReschedulingCommand Request() =>
        new() { RouteId = MarcoRoute, OrderId = FirstOrder, Reason = "Calle cerrada", ResolverCoordinatorId = Ana };

    private Task<ReschedulingDto> Create(CreateReschedulingCommand command, ApplicationDbContext? context = null) =>
        new CreateReschedulingCommandHandler(context ?? _context, UserWith(Marco, Roles.DeliveryPerson), _identity, new ImmediateTransactionRunner(), new NoOpRowLock(), _clock)
            .Handle(command, CancellationToken.None);

    private Task<ReschedulingDto> Resolve(int id, ManualResolution result, string coordinatorId = Ana) =>
        new ResolveReschedulingCommandHandler(_context, UserWith(coordinatorId, Roles.LogisticsCoordinator), _identity, new ImmediateTransactionRunner(), new NoOpRowLock(), _clock)
            .Handle(new ResolveReschedulingCommand { Id = id, ManualResult = result }, CancellationToken.None);

    private Task<OrderStatus> OrderStatus() =>
        _context.Orders.AsNoTracking().Where(o => o.Id == FirstOrder).Select(o => o.Status).SingleAsync();
}
