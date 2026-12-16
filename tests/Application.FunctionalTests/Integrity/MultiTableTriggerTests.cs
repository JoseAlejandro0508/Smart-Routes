using Npgsql;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Smart_Routes.Application.Common.Exceptions;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Routes.Commands.AddReview;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Infrastructure.Data;

namespace Smart_Routes.Application.FunctionalTests.Integrity;

/// <summary>
/// The multi-table rules of the report (3.1-3.3) live in PostgreSQL triggers, so only a real
/// database proves them: each test inserts a row that breaks one rule with direct SQL and checks
/// that the trigger of that rule rejects it (issues #9, #11, #14-#18).
/// </summary>
public class MultiTableTriggerTests : TestBase
{
    private const string Password = "Testing1234!";

    private static readonly DateTimeOffset Tomorrow =
        new(DateTime.UtcNow.Date.AddDays(1), TimeSpan.Zero);

    private static DateOnly Today => DateOnly.FromDateTime(DateTime.UtcNow);

    private string _coordinatorId = null!;
    private string _supervisorId = null!;
    private string _deliveryPersonId = null!;
    private string _otherDeliveryPersonId = null!;
    private int _centerId;
    private int _otherCenterId;
    private int _stopId;
    private int _secondStopId;
    private int _orderId;
    private int _criterionId;
    private int _routeId;
    private DateTimeOffset _routeCreated;

    [SetUp]
    public async Task SeedAsync()
    {
        _coordinatorId = await CreateWithProfileAsync("triggers-coord@local", Roles.LogisticsCoordinator,
            id => new LogisticsCoordinator { Id = id, Specialty = "Urbana" });
        _supervisorId = await CreateWithProfileAsync("triggers-sup@local", Roles.OperationsSupervisor,
            id => new OperationsSupervisor { Id = id, ControlArea = "Centro" });
        _deliveryPersonId = await CreateWithProfileAsync("triggers-dp@local", Roles.DeliveryPerson,
            id => new DeliveryPerson { Id = id, DateOfBirth = new DateOnly(1995, 1, 1), Fleet = "Flota A" });
        _otherDeliveryPersonId = await CreateWithProfileAsync("triggers-dp2@local", Roles.DeliveryPerson,
            id => new DeliveryPerson { Id = id, DateOfBirth = new DateOnly(1996, 2, 2), Fleet = "Flota B" });

        var zone = new Zone { Name = "Zona triggers" };
        await TestApp.AddAsync(zone);

        var center = new DistributionCenter { Name = "Centro triggers", LogisticsProgram = "Urbano" };
        center.CoveredZones.Add(new CenterZone { ZoneId = zone.Id });
        center.AuthorizedCoordinators.Add(new CoordinatorCenter { CoordinatorId = _coordinatorId });
        center.AssignedDeliveryPersons.Add(new DeliveryPersonCenter { DeliveryPersonId = _deliveryPersonId });
        await TestApp.AddAsync(center);
        _centerId = center.Id;

        var otherCenter = new DistributionCenter { Name = "Centro triggers 2", LogisticsProgram = "Urbano" };
        otherCenter.CoveredZones.Add(new CenterZone { ZoneId = zone.Id });
        await TestApp.AddAsync(otherCenter);
        _otherCenterId = otherCenter.Id;

        var stop = new Stop { Address = "Calle triggers 1", ZoneId = zone.Id };
        await TestApp.AddAsync(stop);
        _stopId = stop.Id;
        var secondStop = new Stop { Address = "Calle triggers 2", ZoneId = zone.Id };
        await TestApp.AddAsync(secondStop);
        _secondStopId = secondStop.Id;

        var order = new Order
        {
            Description = "Pedido trigger",
            DeliveryType = DeliveryType.Parcel,
            Priority = OrderPriority.Low,
            WeightKg = 1m,
            EntryDate = Today,
            DeadlineAt = DateTimeOffset.UtcNow.AddDays(1),
            EntryCoordinatorId = _coordinatorId,
            DistributionCenterId = _centerId,
            StopId = _stopId,
            Status = OrderStatus.InRoute
        };
        await TestApp.AddAsync(order);
        _orderId = order.Id;

        var criterion = new BalanceCriterion { Name = "Criterio triggers" };
        await TestApp.AddAsync(criterion);
        _criterionId = criterion.Id;

        var route = new Route
        {
            ScheduledDate = Tomorrow,
            GeneratorCoordinatorId = _coordinatorId,
            DistributionCenterId = _centerId,
            DeliveryPersonId = _deliveryPersonId,
            BalanceCriterionId = _criterionId
        };
        route.RouteOrders.Add(new RouteOrder { OrderId = _orderId });
        route.RouteStops.Add(new RouteStop { StopId = _stopId, VisitOrder = 1 });
        await TestApp.AddAsync(route);
        _routeId = route.Id;
        _routeCreated = route.Created;
    }

    [Test]
    public async Task AnOrderCannotBeInTwoPendingRoutes()
    {
        var secondRoute = await AddRouteAsync(_deliveryPersonId);

        var error = await RawInsertFailsAsync($"INSERT INTO \"RouteOrders\" (\"RouteId\", \"OrderId\") VALUES ({secondRoute}, {_orderId})");

        error.SqlState.ShouldBe("SR100");
        error.MessageText.ShouldContain("vigente");
    }

    [Test]
    public async Task AStopOfAnUncoveredZoneCannotBeAddedToTheRoute()
    {
        var uncoveredZone = new Zone { Name = "Zona no cubierta" };
        await TestApp.AddAsync(uncoveredZone);
        var uncoveredStop = new Stop { Address = "Fuera del centro", ZoneId = uncoveredZone.Id };
        await TestApp.AddAsync(uncoveredStop);

        var error = await RawInsertFailsAsync($"INSERT INTO \"RouteStops\" (\"RouteId\", \"StopId\", \"VisitOrder\") VALUES ({_routeId}, {uncoveredStop.Id}, 99)");

        error.SqlState.ShouldBe("SR101");
    }

    [Test]
    public async Task AStopWithoutOrdersInTheRouteCannotBeAdded()
    {
        var error = await RawInsertFailsAsync($"INSERT INTO \"RouteStops\" (\"RouteId\", \"StopId\", \"VisitOrder\") VALUES ({_routeId}, {_secondStopId}, 98)");

        error.SqlState.ShouldBe("SR102");
    }

    [Test]
    public async Task AReviewCannotBeEarlierThanItsRoute()
    {
        var earlier = _routeCreated.AddMinutes(-1).ToString("O");

        var error = await RawInsertFailsAsync(
            $"INSERT INTO \"Reviews\" (\"Decision\", \"SupervisorId\", \"RouteId\", \"Created\", \"LastModified\") " +
            $"VALUES (0, '{_supervisorId}', {_routeId}, '{earlier}', now())");

        error.SqlState.ShouldBe("SR107");
    }

    [Test]
    public async Task ASecondReviewCannotHaveTheSameDateAsThePreviousOne()
    {
        await ApproveAsync(_routeId, _routeCreated.AddMinutes(1));

        var error = await RawInsertFailsAsync(
            $"INSERT INTO \"Reviews\" (\"Decision\", \"SupervisorId\", \"RouteId\", \"Created\", \"LastModified\") " +
            $"VALUES (0, '{_supervisorId}', {_routeId}, '{_routeCreated.AddMinutes(1):O}', now())");

        error.SqlState.ShouldBe("SR108");
    }

    [Test]
    public async Task AnApprovalRequiresTheDeliveryPersonAssignedToTheCenter()
    {
        var route = await AddRouteAsync(_otherDeliveryPersonId);

        var error = await RawInsertFailsAsync(
            $"INSERT INTO \"Reviews\" (\"Decision\", \"SupervisorId\", \"RouteId\", \"Created\", \"LastModified\") " +
            $"VALUES (0, '{_supervisorId}', {route}, '{DateTimeOffset.UtcNow.AddMinutes(1):O}', now())");

        error.SqlState.ShouldBe("SR105");
    }

    [Test]
    public async Task TheDeliveryPersonCannotHaveTwoApprovedRoutesTheSameDay()
    {
        await ApproveAsync(_routeId, _routeCreated.AddMinutes(1));
        var secondRoute = await AddRouteAsync(_deliveryPersonId);

        var error = await RawInsertFailsAsync(
            $"INSERT INTO \"Reviews\" (\"Decision\", \"SupervisorId\", \"RouteId\", \"Created\", \"LastModified\") " +
            $"VALUES (0, '{_supervisorId}', {secondRoute}, '{DateTimeOffset.UtcNow.AddMinutes(2):O}', now())");

        error.SqlState.ShouldBe("SR106");
    }

    [Test]
    public async Task AReconfiguredRouteMustUseTheCenterAndCriterionOfTheReview()
    {
        var review = new Review
        {
            RouteId = _routeId,
            Decision = ReviewDecision.Rejected,
            Observations = "Incluir más perecederos.",
            SupervisorId = _supervisorId,
            BalanceCriterioId = _criterionId,
            Created = _routeCreated.AddMinutes(1)
        };
        await TestApp.AddAsync(review);

        var otherCriterion = new BalanceCriterion { Name = "Otro criterio" };
        await TestApp.AddAsync(otherCriterion);

        var error = await RawInsertFailsAsync(
            $"INSERT INTO \"Routes\" (\"ScheduledDate\", \"GeneratorCoordinatorId\", \"DistributionCenterId\", \"DeliveryPersonId\", \"BalanceCriterionId\", \"OriginReviewId\", \"Created\", \"LastModified\") " +
            $"VALUES ('{Tomorrow:O}', '{_coordinatorId}', {_centerId}, '{_deliveryPersonId}', {otherCriterion.Id}, {review.Id}, now(), now())");

        error.SqlState.ShouldBe("SR103");

        // A different center is rejected too.
        var centerError = await RawInsertFailsAsync(
            $"INSERT INTO \"Routes\" (\"ScheduledDate\", \"GeneratorCoordinatorId\", \"DistributionCenterId\", \"DeliveryPersonId\", \"BalanceCriterionId\", \"OriginReviewId\", \"Created\", \"LastModified\") " +
            $"VALUES ('{Tomorrow:O}', '{_coordinatorId}', {_otherCenterId}, '{_deliveryPersonId}', {_criterionId}, {review.Id}, now(), now())");
        centerError.SqlState.ShouldBe("SR103");

        // The same center and the criterion of the review are accepted.
        await RawExecuteAsync(
            $"INSERT INTO \"Routes\" (\"ScheduledDate\", \"GeneratorCoordinatorId\", \"DistributionCenterId\", \"DeliveryPersonId\", \"BalanceCriterionId\", \"OriginReviewId\", \"Created\", \"LastModified\") " +
            $"VALUES ('{Tomorrow:O}', '{_coordinatorId}', {_centerId}, '{_deliveryPersonId}', {_criterionId}, {review.Id}, now(), now())");
    }

    [Test]
    public async Task ADeliveryCannotBeEarlierThanTheApproval()
    {
        var approvedAt = _routeCreated.AddMinutes(1);
        await ApproveAsync(_routeId, approvedAt);

        var error = await RawInsertFailsAsync(
            $"INSERT INTO \"DeliveryRecords\" (\"DeliveredAt\", \"Result\", \"RouteId\", \"OrderId\", \"Created\", \"LastModified\") " +
            $"VALUES ('{approvedAt.AddMinutes(-1):O}', 0, {_routeId}, {_orderId}, now(), now())");

        error.SqlState.ShouldBe("SR109");
    }

    [Test]
    public async Task AReschedulingCannotBeEarlierThanTheApproval()
    {
        var approvedAt = _routeCreated.AddMinutes(1);
        await ApproveAsync(_routeId, approvedAt);

        var error = await RawInsertFailsAsync(
            $"INSERT INTO \"Reschedulings\" (\"RequestDate\", \"Reason\", \"Status\", \"RouteId\", \"OrderId\", \"ResolverCoordinatorId\", \"Created\", \"LastModified\") " +
            $"VALUES ('{approvedAt.AddMinutes(-1):O}', 'Calle cerrada', 0, {_routeId}, {_orderId}, '{_coordinatorId}', now(), now())");

        error.SqlState.ShouldBe("SR111");
    }

    [Test]
    public async Task AResourceLockedByAnotherTransactionGivesAnImmediateConflict()
    {
        using var lockedScope = FunctionalTestSetup.ScopeFactory.CreateScope();
        var lockedContext = lockedScope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        await using var transaction = await lockedContext.Database.BeginTransactionAsync();
        var lockSql = "SELECT 1 FROM \"Routes\" WHERE \"Id\" = " + _routeId + " FOR UPDATE";
        await lockedContext.Database.ExecuteSqlRawAsync(lockSql);

        try
        {
            using var handlerScope = FunctionalTestSetup.ScopeFactory.CreateScope();
            var handlerContext = handlerScope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var handler = new AddReviewCommandHandler(
                handlerContext,
                handlerScope.ServiceProvider.GetRequiredService<IUser>(),
                new TransactionRunner(handlerContext),
                new PessimisticRowLock(handlerContext),
                Mock.Of<IRouteGenerator>());

            // The pessimistic lock does not wait (NOWAIT): the loser gets a 409 at once.
            ConflictException? error = null;
            try
            {
                await handler.Handle(
                    new AddReviewCommand { RouteId = _routeId, Decision = ReviewDecision.Approved },
                    default);
            }
            catch (ConflictException exception)
            {
                error = exception;
            }

            error.ShouldNotBeNull();
            error.Message.ShouldContain("modificado");
        }
        finally
        {
            await transaction.RollbackAsync();
        }
    }

    private static async Task<string> CreateWithProfileAsync<TProfile>(string email, string role, Func<string, TProfile> profile)
        where TProfile : class
    {
        var id = await TestApp.RunAsUserAsync(email, Password, [role]);
        await TestApp.AddAsync(profile(id));
        return id;
    }

    private async Task<int> AddRouteAsync(string deliveryPersonId)
    {
        var route = new Route
        {
            ScheduledDate = Tomorrow,
            GeneratorCoordinatorId = _coordinatorId,
            DistributionCenterId = _centerId,
            DeliveryPersonId = deliveryPersonId,
            BalanceCriterionId = _criterionId
        };
        await TestApp.AddAsync(route);
        return route.Id;
    }

    private Task ApproveAsync(int routeId, DateTimeOffset created) =>
        RawExecuteAsync(
            $"INSERT INTO \"Reviews\" (\"Decision\", \"SupervisorId\", \"RouteId\", \"Created\", \"LastModified\") " +
            $"VALUES (0, '{_supervisorId}', {routeId}, '{created:O}', now())");

    private static async Task RawExecuteAsync(string sql)
    {
        using var scope = FunctionalTestSetup.ScopeFactory.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        await context.Database.ExecuteSqlRawAsync(sql);
    }

    private static async Task<PostgresException> RawInsertFailsAsync(string sql)
    {
        using var scope = FunctionalTestSetup.ScopeFactory.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        try
        {
            await context.Database.ExecuteSqlRawAsync(sql);
        }
        catch (PostgresException exception)
        {
            return exception;
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException postgresException)
        {
            return postgresException;
        }

        throw new AssertionException($"The insert did not fail: {sql}");
    }
}
