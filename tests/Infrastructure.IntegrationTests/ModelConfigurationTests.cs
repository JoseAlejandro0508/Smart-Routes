using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Metadata;

using Smart_Routes.Domain.Entities;
using Smart_Routes.Infrastructure.Data;

namespace Smart_Routes.Infrastructure.IntegrationTests;

/// <summary>
/// Checks that the EF Core model is built with the tables, unique indexes and check
/// constraints of the design report, without opening a connection to SQL Server.
/// </summary>
public class ModelConfigurationTests
{
    private static ApplicationDbContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseSqlServer("Server=(local);Database=SmartRoutes;Trusted_Connection=True;TrustServerCertificate=True")
            .Options;
        return new ApplicationDbContext(options);
    }

    [Test]
    public void Model_contains_all_relational_entities()
    {
        using var context = CreateContext();

        var names = context.Model.GetEntityTypes().Select(e => e.ClrType.Name).ToList();

        string[] expected =
        [
            nameof(Administrator), nameof(LogisticsCoordinator), nameof(DeliveryPerson),
            nameof(OperationsSupervisor), nameof(DistributionCenter), nameof(Zone),
            nameof(CenterZone), nameof(CoordinatorCenter), nameof(DeliveryPersonCenter),
            nameof(Stop), nameof(Order), nameof(BalanceCriterion), nameof(BalanceParameter),
            nameof(Route), nameof(RouteOrder), nameof(RouteStop), nameof(RouteParameter),
            nameof(Review), nameof(ReviewParameter), nameof(DeliveryRecord),
            nameof(Rescheduling), nameof(OutboxMessage)
        ];

        Assert.That(names, Is.SupersetOf(expected));
    }

    [Test]
    public void Model_configures_the_unique_indexes_of_the_design()
    {
        using var context = CreateContext();

        var unique = context.Model.GetEntityTypes()
            .SelectMany(e => e.GetIndexes())
            .Where(i => i.IsUnique)
            .Select(i => $"{i.DeclaringEntityType.ClrType.Name}({string.Join(", ", i.Properties.Select(p => p.Name))})")
            .ToList();

        // RF-17: anti-duplicates per center, stop, delivery type, description and entry day.
        Assert.That(unique, Does.Contain("Order(DistributionCenterId, StopId, DeliveryType, Description, EntryDate)"));

        // A visit position is not repeated inside a route.
        Assert.That(unique, Does.Contain("RouteStop(RouteId, VisitOrder)"));

        // One-to-one relationships: reconfection, order-in-route and rescheduling.
        Assert.That(unique, Has.Some.Matches<string>(s => s.StartsWith("Route(OriginReviewId)")));
        Assert.That(unique, Has.Some.Matches<string>(s => s.StartsWith("DeliveryRecord(RouteId, OrderId)")));
        Assert.That(unique, Has.Some.Matches<string>(s => s.StartsWith("Rescheduling(RouteId, OrderId)")));
    }

    [Test]
    public void Model_configures_the_check_constraints_of_the_design()
    {
        using var context = CreateContext();

        // The runtime model is read-optimized and drops check constraints; the design-time model keeps them.
        var model = context.GetService<IDesignTimeModel>().Model;

        var checks = model.GetEntityTypes()
            .SelectMany(e => e.GetCheckConstraints())
            .Select(c => c.Name)
            .ToList();

        Assert.That(checks, Is.SupersetOf(new[]
        {
            "CK_Orders_WeightKg",
            "CK_Orders_DeadlineAt",
            "CK_Reviews_Observations",
            "CK_Routes_ScheduledDate",
            "CK_RouteStops_VisitOrder",
            "CK_Reschedulings_Resolution",
            "CK_BalanceParameters_TargetDeliveryType"
        }));
    }

    [Test]
    public void Model_configures_the_composite_keys_of_the_union_tables()
    {
        using var context = CreateContext();

        var keys = context.Model.GetEntityTypes()
            .SelectMany(e => e.GetKeys())
            .Select(k => $"{k.DeclaringEntityType.ClrType.Name}({string.Join(", ", k.Properties.Select(p => p.Name))})")
            .ToList();

        Assert.That(keys, Does.Contain("RouteOrder(RouteId, OrderId)"));
        Assert.That(keys, Does.Contain("RouteStop(RouteId, StopId)"));
        Assert.That(keys, Does.Contain("RouteParameter(RouteId, BalanceCriterionId)"));
        Assert.That(keys, Does.Contain("ReviewParameter(ReviewId, BalanceParameterId)"));
        Assert.That(keys, Does.Contain("CenterZone(DistributionCenterId, ZoneId)"));
        Assert.That(keys, Does.Contain("CoordinatorCenter(CoordinatorId, DistributionCenterId)"));
        Assert.That(keys, Does.Contain("DeliveryPersonCenter(DeliveryPersonId, DistributionCenterId)"));
    }
}
