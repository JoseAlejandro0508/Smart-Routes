using Microsoft.EntityFrameworkCore;
using Moq;
using NUnit.Framework;
using Shouldly;
using Smart_Routes.Application.Common.Exceptions;
using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Routes.Commands.AddReview;
using Smart_Routes.Application.Routes.Services;
using Smart_Routes.Application.UnitTests.Common;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Infrastructure.Data;
using static Smart_Routes.Application.UnitTests.Deliveries.DeliveryTestData;

namespace Smart_Routes.Application.UnitTests.Routes;

/// <summary>
/// Multi-table rules of the review command (issues #14, #15, #16): a route with deliveries or a
/// rebuilt route admits no more reviews, an approval assigns the delivery person for the day, and
/// only a rejection with a criterion regenerates the route.
/// </summary>
public class AddReviewCommandHandlerTests
{
    private ApplicationDbContext _context = null!;

    [SetUp]
    public void SetUp()
    {
        _context = CreateContext();

        // The delivery person of each route works in its center, as an approval requires.
        _context.DeliveryPersonCenters.AddRange(
            new DeliveryPersonCenter { DeliveryPersonId = Marco, DistributionCenterId = 1 },
            new DeliveryPersonCenter { DeliveryPersonId = Luis, DistributionCenterId = 2 });
        _context.SaveChanges();
        _context.ChangeTracker.Clear();
    }

    [TearDown]
    public void TearDown() => _context.Dispose();

    [Test]
    public async Task RouteWithDeliveriesCannotBeReviewed()
    {
        AddDelivery(_context, DeliveryResult.Failed);

        var error = await Should.ThrowAsync<ConflictException>(() => Handler().Handle(Rejected(), default));

        error.Message.ShouldContain("entregas");
    }

    [Test]
    public async Task RouteWithAReconfiguredRouteCannotBeReviewed()
    {
        var originReviewId = (await _context.Reviews.FirstAsync(r => r.RouteId == MarcoRoute)).Id;
        _context.Routes.Add(new Route
        {
            ScheduledDate = Now.AddDays(1),
            GeneratorCoordinatorId = Ana,
            DistributionCenterId = 1,
            DeliveryPersonId = Marco,
            BalanceCriterionId = 1,
            OriginReviewId = originReviewId
        });
        await _context.SaveChangesAsync();
        _context.ChangeTracker.Clear();

        var error = await Should.ThrowAsync<ConflictException>(() => Handler().Handle(Rejected(), default));

        error.Message.ShouldContain("reconfeccionada");
    }

    [Test]
    public async Task ApprovedReviewCannotIndicateReconfectionParameters()
    {
        var command = new AddReviewCommand
        {
            RouteId = MarcoRoute,
            Decision = ReviewDecision.Approved,
            BalanceCritertiaId = 1
        };

        await Should.ThrowAsync<ValidationException>(() => Handler().Handle(command, default));
    }

    [Test]
    public async Task ApprovingRequiresTheDeliveryPersonAssignedToTheCenter()
    {
        var assignment = await _context.DeliveryPersonCenters.SingleAsync(d => d.DeliveryPersonId == Marco);
        _context.DeliveryPersonCenters.Remove(assignment);
        await _context.SaveChangesAsync();
        _context.ChangeTracker.Clear();

        var command = new AddReviewCommand { RouteId = MarcoRoute, Decision = ReviewDecision.Approved };
        var error = await Should.ThrowAsync<ConflictException>(() => Handler().Handle(command, default));

        error.Message.ShouldContain("asignado al centro");
    }

    [Test]
    public async Task ASecondApprovedRouteForTheSameDeliveryPersonAndDayIsRejected()
    {
        // Marco's first route is approved; another pending route of his on the same day cannot be approved too.
        var other = new Route
        {
            ScheduledDate = new DateTimeOffset(2026, 12, 2, 0, 0, 0, TimeSpan.Zero),
            GeneratorCoordinatorId = Ana,
            DistributionCenterId = 1,
            DeliveryPersonId = Marco,
            BalanceCriterionId = 1
        };
        other.RouteOrders.Add(new RouteOrder { OrderId = SecondOrder });
        _context.Routes.Add(other);
        await _context.SaveChangesAsync();
        _context.ChangeTracker.Clear();

        var command = new AddReviewCommand { RouteId = other.Id, Decision = ReviewDecision.Approved };
        var error = await Should.ThrowAsync<ConflictException>(() => Handler().Handle(command, default));

        error.Message.ShouldContain("otra ruta aprobada");
    }

    [Test]
    public async Task ARejectionWithACriterionRegeneratesTheRoute()
    {
        var generator = new Mock<IRouteGenerator>();

        await Handler(generator.Object).Handle(
            new AddReviewCommand
            {
                RouteId = MarcoRoute,
                Decision = ReviewDecision.Rejected,
                Observations = "El peso supera el límite.",
                BalanceCritertiaId = 1
            },
            default);

        generator.Verify(g => g.RegenerateAsync(It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Test]
    public async Task AnApprovalWithoutCriteriaDoesNotRegenerate()
    {
        var generator = new Mock<IRouteGenerator>();

        await Handler(generator.Object).Handle(
            new AddReviewCommand { RouteId = LuisRoute, Decision = ReviewDecision.Approved },
            default);

        generator.Verify(g => g.RegenerateAsync(It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    private AddReviewCommandHandler Handler(IRouteGenerator? generator = null) =>
        new(
            _context,
            UserWith("sofia", Roles.OperationsSupervisor),
            new ImmediateTransactionRunner(),
            new NoOpRowLock(),
            generator ?? Mock.Of<IRouteGenerator>());

    private static AddReviewCommand Rejected() => new()
    {
        RouteId = MarcoRoute,
        Decision = ReviewDecision.Rejected,
        Observations = "No cumple los criterios."
    };
}
