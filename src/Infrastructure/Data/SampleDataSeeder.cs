using Microsoft.EntityFrameworkCore;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Domain.Routing;

namespace Smart_Routes.Infrastructure.Data;

/// <summary>Identifiers of the demo users that take part in the sample data.</summary>
/// <param name="Ana">Coordinator of Centro Habana.</param>
/// <param name="Pedro">Coordinator of the other two centers.</param>
/// <param name="Sofia">Supervisor.</param>
/// <param name="Raul">Supervisor.</param>
/// <param name="Marco">Delivery person of Flota Centro.</param>
/// <param name="Laura">Delivery person of Flota Centro.</param>
/// <param name="Diego">Delivery person of Flota Este.</param>
/// <param name="Elena">Delivery person of Flota Este.</param>
public sealed record SampleUsers(
    string Ana,
    string Pedro,
    string Sofia,
    string Raul,
    string Marco,
    string Laura,
    string Diego,
    string Elena);

/// <summary>
/// Completes the demo data with enough centers, orders and finished routes to try every flow and report.
/// </summary>
/// <remarks>
/// The content is always the same; only the dates change, because they are relative to the current day.
/// The rows are written directly, without the commands that check the rules, so the data itself has to
/// respect them: <c>SampleDataSeederTests</c> verifies it.
/// </remarks>
public class SampleDataSeeder
{
    private static readonly string[] Parcels = ["Zapatos", "Teléfono móvil", "Juego de sábanas", "Herramientas", "Libros", "Ventilador"];
    private static readonly string[] Documents = ["Contrato", "Factura", "Pasaporte", "Expediente", "Título universitario", "Poder notarial"];
    private static readonly string[] Perishables = ["Queso", "Flores", "Medicamentos", "Pescado", "Tarta de cumpleaños", "Frutas"];

    private readonly ApplicationDbContext _context;
    private readonly SampleUsers _users;

    // Start of the current day in UTC.
    private readonly DateTimeOffset _today;

    /// <summary>Creates the seeder.</summary>
    /// <param name="context">Database.</param>
    /// <param name="users">Demo users, already created.</param>
    /// <param name="now">Current time; the dates of the data are relative to its day.</param>
    public SampleDataSeeder(ApplicationDbContext context, SampleUsers users, DateTimeOffset now)
    {
        _context = context;
        _users = users;
        _today = new DateTimeOffset(now.UtcDateTime.Date, TimeSpan.Zero);
    }

    /// <summary>What happened to an order in a route.</summary>
    private enum Outcome
    {
        NotAttempted,
        OnTime,
        Late,
        Failed,
        FailedAndRescheduled,
        FailedAndReassigned,
        FailedAndReturned,
        FailedWithRequestInProgress,

        /// <summary>The delivery person asked to reschedule it before trying to deliver it.</summary>
        PendingRequest
    }

    /// <summary>Adds the sample data, unless it was already added.</summary>
    public async Task SeedAsync(CancellationToken cancellationToken = default)
    {
        // This profile is saved together with the rest of the data, so it is there if and only if the data is.
        if (await _context.DeliveryPersons.AnyAsync(p => p.Id == _users.Diego, cancellationToken))
        {
            return;
        }

        AddProfiles();

        var habana = await FindOrAddCenterAsync("Centro Habana", "Programa urbano", -82.374, 23.132, cancellationToken);
        var este = await FindOrAddCenterAsync("Centro Este", "Programa intermunicipal", -82.331, 23.121, cancellationToken);
        var sur = await FindOrAddCenterAsync("Centro Sur", "Programa residencial", -82.385, 23.098, cancellationToken);

        AssignCoordinator(habana, _users.Ana);
        AssignCoordinator(este, _users.Pedro);
        AssignCoordinator(sur, _users.Pedro);
        AssignDeliveryPersons(habana, _users.Marco, _users.Laura);
        AssignDeliveryPersons(este, _users.Diego, _users.Elena);
        AssignDeliveryPersons(sur, _users.Diego, _users.Elena);

        var centro = await FindOrAddZoneAsync("Centro", cancellationToken, habana);
        var vedado = await FindOrAddZoneAsync("Vedado", cancellationToken, habana);
        var plaza = await FindOrAddZoneAsync("Plaza", cancellationToken, habana);
        var habanaVieja = await FindOrAddZoneAsync("Habana Vieja", cancellationToken, este);
        var guanabacoa = await FindOrAddZoneAsync("Guanabacoa", cancellationToken, este);
        var cerro = await FindOrAddZoneAsync("Cerro", cancellationToken, este, sur);
        var diezDeOctubre = await FindOrAddZoneAsync("Diez de Octubre", cancellationToken, sur);
        var marianao = await FindOrAddZoneAsync("Marianao", cancellationToken, sur);

        Stop[] habanaStops =
        [
            AddStop("San Rafael #310", centro, -82.3665, 23.1372),
            AddStop("Neptuno #655", centro, -82.3712, 23.1389),
            AddStop("Línea #801", vedado, -82.3968, 23.1402),
            AddStop("Calle G #256", vedado, -82.3903, 23.1376),
            AddStop("Avenida Paseo #604", plaza, -82.3961, 23.1287)
        ];
        Stop[] cerroStops =
        [
            AddStop("Calzada del Cerro #1420", cerro, -82.3795, 23.1126),
            AddStop("Ayestarán #512", cerro, -82.3838, 23.1187)
        ];
        Stop[] esteStops =
        [
            AddStop("Obispo #360", habanaVieja, -82.3538, 23.1385),
            AddStop("Mercaderes #111", habanaVieja, -82.3502, 23.1391),
            AddStop("Calle Cuba #64", habanaVieja, -82.3521, 23.1349),
            AddStop("Calle Martí #7", guanabacoa, -82.3013, 23.1241),
            AddStop("Pepe Antonio #208", guanabacoa, -82.2996, 23.1216),
            AddStop("Corral Falso #95", guanabacoa, -82.3049, 23.1203),
            .. cerroStops
        ];
        Stop[] surStops =
        [
            AddStop("Calzada de Diez de Octubre #1208", diezDeOctubre, -82.3641, 23.1012),
            AddStop("Santa Catalina #455", diezDeOctubre, -82.3702, 23.0968),
            AddStop("Avenida 51 #11018", marianao, -82.4281, 23.0853),
            AddStop("Calle 100 #4902", marianao, -82.4243, 23.0881),
            .. cerroStops
        ];

        var shortRoutes = AddCriterion(
            "Rutas cortas",
            "Pocas paradas y poco peso por vehículo.",
            null,
            new BalanceParameter { Name = "Máximo de paradas", Metric = BalanceMetric.StopCount, Operator = ComparisonOperator.LessThanOrEqual, AppliedValue = 5 },
            new BalanceParameter { Name = "Peso máximo", Metric = BalanceMetric.TotalWeight, Operator = ComparisonOperator.LessThanOrEqual, AppliedValue = 40 });
        var perishables = AddCriterion(
            "Prioridad a perecederos",
            "Al menos un quinto de los pedidos son perecederos.",
            _users.Pedro,
            new BalanceParameter
            {
                Name = "Proporción de perecederos",
                Metric = BalanceMetric.DeliveryTypeProportion,
                Operator = ComparisonOperator.GreaterThanOrEqual,
                TargetDeliveryType = DeliveryType.Perishable,
                AppliedValue = 0.2m
            },
            new BalanceParameter { Name = "Mínimo de pedidos", Metric = BalanceMetric.OrderCount, Operator = ComparisonOperator.GreaterThanOrEqual, AppliedValue = 4 });

        // Each route is saved as it is added (see the route methods): the database triggers of the
        // multi-table rules must see every route complete before the next one reuses its orders.
        await AddHabanaRoutesAsync(habana, AddOrders(habana, _users.Ana, "CH", 21, habanaStops), shortRoutes, perishables, cancellationToken);
        await AddEsteRoutesAsync(este, AddOrders(este, _users.Pedro, "CE", 22, esteStops), shortRoutes, perishables, cancellationToken);
        await AddSurRoutesAsync(sur, AddOrders(sur, _users.Pedro, "CS", 22, surStops), shortRoutes, perishables, cancellationToken);
    }

    // In each center the routes are added in chronological order, because each one changes the status of
    // its orders. The last orders are not in any route, so the generator has something to work with.

    private async Task AddHabanaRoutesAsync(DistributionCenter center, Order[] orders, BalanceCriterion shortRoutes, BalanceCriterion perishables, CancellationToken cancellationToken)
    {
        var first = AddRoute(center, _users.Ana, _users.Marco, shortRoutes, -10, orders[0..6]);
        Approve(first, _users.Sofia);
        Deliver(first, Outcome.OnTime, Outcome.OnTime, Outcome.Late, Outcome.OnTime, Outcome.FailedAndRescheduled, Outcome.OnTime);
        // Saved before the next route reuses one of its orders: the triggers must see this route
        // complete (delivery records and resolved reschedulings included).
        await _context.SaveChangesAsync(cancellationToken);

        var second = AddRoute(center, _users.Ana, _users.Laura, perishables, -8, [orders[4], .. orders[6..10]]);
        Approve(second, _users.Sofia);
        Deliver(second, Outcome.Late, Outcome.OnTime, Outcome.OnTime, Outcome.FailedAndReturned, Outcome.OnTime);
        await _context.SaveChangesAsync(cancellationToken);

        // Rejected, and its orders went out in a route generated the next day.
        var rejected = AddRoute(center, _users.Ana, _users.Marco, shortRoutes, -4, orders[10..14], createdDaysBefore: 2);
        Reject(rejected, _users.Raul, "El peso supera lo que admite el vehículo.");
        await _context.SaveChangesAsync(cancellationToken);

        var replacement = AddRoute(center, _users.Ana, _users.Marco, perishables, -4, orders[10..14]);
        Approve(replacement, _users.Raul);
        Deliver(replacement, Outcome.OnTime, Outcome.Late, Outcome.OnTime, Outcome.OnTime);
        await _context.SaveChangesAsync(cancellationToken);

        // In modification: the supervisor asked to rebuild it with another criterion. The new route waits for its review.
        var toModify = AddRoute(center, _users.Ana, _users.Laura, shortRoutes, 2, orders[14..17], createdDaysBefore: 3);
        var review = Reject(toModify, _users.Sofia, "Incluir más perecederos.", perishables);
        await _context.SaveChangesAsync(cancellationToken);

        var reconfigured = AddRoute(center, _users.Ana, _users.Laura, perishables, 2, orders[14..17], createdDaysBefore: 3);
        reconfigured.Created = review.Created.AddMinutes(1);
        reconfigured.OriginReview = review;
        await _context.SaveChangesAsync(cancellationToken);
    }

    private async Task AddEsteRoutesAsync(DistributionCenter center, Order[] orders, BalanceCriterion shortRoutes, BalanceCriterion perishables, CancellationToken cancellationToken)
    {
        var first = AddRoute(center, _users.Pedro, _users.Diego, perishables, -9, orders[0..6]);
        Approve(first, _users.Raul);
        Deliver(first, Outcome.OnTime, Outcome.OnTime, Outcome.OnTime, Outcome.FailedAndRescheduled, Outcome.Late, Outcome.OnTime);
        await _context.SaveChangesAsync(cancellationToken);

        // The fourth order fails again here and is delivered in its third route.
        var second = AddRoute(center, _users.Pedro, _users.Elena, shortRoutes, -7, [orders[3], .. orders[6..10]]);
        Approve(second, _users.Raul);
        Deliver(second, Outcome.FailedAndRescheduled, Outcome.OnTime, Outcome.OnTime, Outcome.OnTime, Outcome.OnTime);
        await _context.SaveChangesAsync(cancellationToken);

        var third = AddRoute(center, _users.Pedro, _users.Diego, perishables, -3, [orders[3], .. orders[10..13]]);
        Approve(third, _users.Sofia);
        Deliver(third, Outcome.Late, Outcome.OnTime, Outcome.Failed, Outcome.OnTime);
        await _context.SaveChangesAsync(cancellationToken);

        // Today's route, still without deliveries.
        var current = AddRoute(center, _users.Pedro, _users.Elena, shortRoutes, 0, orders[13..16]);
        Approve(current, _users.Raul);
        Deliver(current, Outcome.NotAttempted, Outcome.PendingRequest, Outcome.NotAttempted);
        await _context.SaveChangesAsync(cancellationToken);
    }

    private async Task AddSurRoutesAsync(DistributionCenter center, Order[] orders, BalanceCriterion shortRoutes, BalanceCriterion perishables, CancellationToken cancellationToken)
    {
        var first = AddRoute(center, _users.Pedro, _users.Diego, shortRoutes, -6, orders[0..5]);
        Approve(first, _users.Sofia);
        Deliver(first, Outcome.OnTime, Outcome.FailedAndReassigned, Outcome.OnTime, Outcome.Late, Outcome.OnTime);
        await _context.SaveChangesAsync(cancellationToken);

        var second = AddRoute(center, _users.Pedro, _users.Elena, perishables, -2, [orders[1], .. orders[5..9]]);
        Approve(second, _users.Raul);
        Deliver(second, Outcome.Late, Outcome.OnTime, Outcome.OnTime, Outcome.FailedWithRequestInProgress, Outcome.OnTime);
        await _context.SaveChangesAsync(cancellationToken);

        // Pending approval.
        AddRoute(center, _users.Pedro, _users.Diego, perishables, 1, orders[9..13]);
        await _context.SaveChangesAsync(cancellationToken);

        var rejected = AddRoute(center, _users.Pedro, _users.Elena, shortRoutes, 1, orders[13..16]);
        Reject(rejected, _users.Sofia, "Hay demasiada distancia entre las paradas.");
        await _context.SaveChangesAsync(cancellationToken);
    }

    private void AddProfiles()
    {
        _context.LogisticsCoordinators.Add(new LogisticsCoordinator { Id = _users.Pedro, Specialty = "Coordinación intermunicipal" });
        _context.OperationsSupervisors.Add(new OperationsSupervisor { Id = _users.Raul, ControlArea = "Este y Sur" });
        _context.DeliveryPersons.AddRange(
            new DeliveryPerson { Id = _users.Laura, DateOfBirth = new DateOnly(1992, 3, 14), Fleet = "Flota Centro" },
            new DeliveryPerson { Id = _users.Diego, DateOfBirth = new DateOnly(1988, 11, 2), Fleet = "Flota Este" },
            new DeliveryPerson { Id = _users.Elena, DateOfBirth = new DateOnly(1998, 7, 25), Fleet = "Flota Este" });
    }

    private async Task<DistributionCenter> FindOrAddCenterAsync(
        string name, string program, double longitude, double latitude, CancellationToken cancellationToken)
    {
        var center = await _context.DistributionCenters
            .Include(c => c.CoveredZones)
            .Include(c => c.AuthorizedCoordinators)
            .Include(c => c.AssignedDeliveryPersons)
            .FirstOrDefaultAsync(c => c.Name == name, cancellationToken);

        if (center is null)
        {
            center = new DistributionCenter { Name = name, LogisticsProgram = program, X = longitude, Y = latitude };
            _context.DistributionCenters.Add(center);
        }

        return center;
    }

    private async Task<Zone> FindOrAddZoneAsync(string name, CancellationToken cancellationToken, params DistributionCenter[] centers)
    {
        var zone = await _context.Zones.FirstOrDefaultAsync(z => z.Name == name, cancellationToken);
        if (zone is null)
        {
            zone = new Zone { Name = name };
            _context.Zones.Add(zone);
        }

        foreach (var center in centers.Where(c => c.CoveredZones.All(cz => cz.ZoneId != zone.Id || zone.Id == 0)))
        {
            center.CoveredZones.Add(new CenterZone { Zone = zone });
        }

        return zone;
    }

    private static void AssignCoordinator(DistributionCenter center, string coordinatorId)
    {
        if (center.AuthorizedCoordinators.All(cc => cc.CoordinatorId != coordinatorId))
        {
            center.AuthorizedCoordinators.Add(new CoordinatorCenter { CoordinatorId = coordinatorId });
        }
    }

    private static void AssignDeliveryPersons(DistributionCenter center, params string[] deliveryPersonIds)
    {
        foreach (var id in deliveryPersonIds.Where(id => center.AssignedDeliveryPersons.All(dc => dc.DeliveryPersonId != id)))
        {
            center.AssignedDeliveryPersons.Add(new DeliveryPersonCenter { DeliveryPersonId = id });
        }
    }

    private Stop AddStop(string address, Zone zone, double longitude, double latitude)
    {
        var stop = new Stop { Address = address, Zone = zone, X = longitude, Y = latitude };
        _context.Stops.Add(stop);
        return stop;
    }

    private BalanceCriterion AddCriterion(string name, string description, string? authorId, params BalanceParameter[] parameters)
    {
        var criterion = new BalanceCriterion { Name = name, Description = description, AuthorCoordinatorId = authorId };
        foreach (var parameter in parameters)
        {
            criterion.Parameters.Add(parameter);
        }

        _context.BalanceCriteria.Add(criterion);
        return criterion;
    }

    /// <summary>Adds pending orders that go through every combination of delivery type and priority.</summary>
    private Order[] AddOrders(DistributionCenter center, string coordinatorId, string prefix, int count, Stop[] stops)
    {
        var orders = Enumerable.Range(0, count)
            .Select(i =>
            {
                var type = (DeliveryType)(i % 3);
                var names = type switch
                {
                    DeliveryType.Parcel => Parcels,
                    DeliveryType.Documents => Documents,
                    _ => Perishables
                };

                return new Order
                {
                    Description = $"{names[i / 3 % names.Length]} ({prefix}-{i + 1:00})",
                    DeliveryType = type,
                    Priority = (OrderPriority)(i / 3 % 3),
                    WeightKg = type == DeliveryType.Documents ? 0.3m : 1.5m + i * 7 % 10,
                    EntryDate = DateOnly.FromDateTime(_today.AddDays(-1).Date),
                    Created = _today.AddDays(-1).AddHours(8),
                    DeadlineAt = _today.AddDays(5 + i % 3).AddHours(18),
                    EntryCoordinatorId = coordinatorId,
                    DistributionCenter = center,
                    Stop = stops[i % stops.Length]
                };
            })
            .ToArray();

        _context.Orders.AddRange(orders);
        return orders;
    }

    /// <summary>Adds a route pending approval, created at 10:00 some days before the scheduled one.</summary>
    /// <param name="center">Center of the route.</param>
    /// <param name="coordinatorId">Coordinator who generated it.</param>
    /// <param name="deliveryPersonId">Delivery person who executes it.</param>
    /// <param name="criterion">Criterion applied.</param>
    /// <param name="day">Scheduled day, relative to today.</param>
    /// <param name="orders">Orders of the route.</param>
    /// <param name="createdDaysBefore">Days between the creation and the scheduled day.</param>
    private Route AddRoute(
        DistributionCenter center,
        string coordinatorId,
        string deliveryPersonId,
        BalanceCriterion criterion,
        int day,
        Order[] orders,
        int createdDaysBefore = 1)
    {
        var scheduled = _today.AddDays(day);

        // A route for a future day was created yesterday at the latest, so nothing happens after now.
        var createdDay = scheduled.AddDays(-createdDaysBefore);
        if (createdDay >= _today)
        {
            createdDay = _today.AddDays(-1);
        }

        var route = new Route
        {
            ScheduledDate = scheduled,
            Created = createdDay.AddHours(10),
            GeneratorCoordinatorId = coordinatorId,
            DistributionCenter = center,
            DeliveryPersonId = deliveryPersonId,
            BalanceCriterion = criterion
        };

        foreach (var order in orders)
        {
            // The first route of an order decides its dates. In the next ones it keeps them.
            if (order.RouteOrders.Count == 0)
            {
                order.EntryDate = DateOnly.FromDateTime(createdDay.AddDays(-1).Date);
                order.Created = createdDay.AddDays(-1).AddHours(8);
                order.DeadlineAt = scheduled.AddHours(18);
            }

            order.Status = OrderStatus.InRoute;

            var routeOrder = new RouteOrder { Route = route, Order = order };
            route.RouteOrders.Add(routeOrder);
            order.RouteOrders.Add(routeOrder);
        }

        AddItinerary(route, center, orders);
        _context.Routes.Add(route);
        return route;
    }

    private static void AddItinerary(Route route, DistributionCenter center, Order[] orders)
    {
        var stops = orders.Select(o => o.Stop).Distinct().ToList();
        var points = stops.Select(s => new GeoPoint(s.X!.Value, s.Y!.Value)).ToList();

        // Same order as a generated route, with straight-line distances to avoid calling the map service.
        points.Insert(0, GeoPoint.From(center.X, center.Y) ?? points[0]);
        var (distances, _) = GeoDistance.EstimateMatrix(points, roadFactor: 1.3, speedKmh: 30);

        var position = 1;
        foreach (var index in StopSequencer.Sequence(distances, returnToStart: true))
        {
            route.RouteStops.Add(new RouteStop { Stop = stops[index - 1], VisitOrder = position++ });
        }
    }

    private static void Approve(Route route, string supervisorId) =>
        AddReview(route, supervisorId, ReviewDecision.Approved, "Criterios cumplidos.", null);

    private static Review Reject(Route route, string supervisorId, string observations, BalanceCriterion? newCriterion = null)
    {
        foreach (var routeOrder in route.RouteOrders)
        {
            routeOrder.Order.Status = OrderStatus.Pending;
        }

        return AddReview(route, supervisorId, ReviewDecision.Rejected, observations, newCriterion);
    }

    private static Review AddReview(
        Route route, string supervisorId, ReviewDecision decision, string observations, BalanceCriterion? newCriterion)
    {
        var review = new Review
        {
            Route = route,
            SupervisorId = supervisorId,
            Decision = decision,
            Observations = observations,
            BalanceCriterion = newCriterion,
            Created = route.Created.AddHours(5)
        };
        route.Reviews.Add(review);
        return review;
    }

    /// <summary>Records what happened to each order of an approved route, in the order they were added to it.</summary>
    private static void Deliver(Route route, params Outcome[] outcomes)
    {
        for (var i = 0; i < outcomes.Length; i++)
        {
            var routeOrder = route.RouteOrders[i];
            var outcome = outcomes[i];
            var attemptedAt = route.ScheduledDate.AddHours(outcome == Outcome.Late ? 20 : 9).AddMinutes(25 * i);

            if (outcome is Outcome.OnTime or Outcome.Late)
            {
                routeOrder.DeliveryRecord = new DeliveryRecord { DeliveredAt = attemptedAt, Result = DeliveryResult.Successful };
                routeOrder.Order.Status = OrderStatus.Delivered;
            }
            else if (outcome is not (Outcome.NotAttempted or Outcome.PendingRequest))
            {
                routeOrder.DeliveryRecord = new DeliveryRecord
                {
                    DeliveredAt = attemptedAt,
                    Result = DeliveryResult.Failed,
                    Observations = "No había nadie en la dirección."
                };
            }

            AddRescheduling(route, routeOrder, outcome);
        }
    }

    private static void AddRescheduling(Route route, RouteOrder routeOrder, Outcome outcome)
    {
        ManualResolution? result = outcome switch
        {
            Outcome.FailedAndRescheduled => ManualResolution.Rescheduled,
            Outcome.FailedAndReassigned => ManualResolution.Reassigned,
            Outcome.FailedAndReturned => ManualResolution.ReturnedToWarehouse,
            _ => null
        };

        if (result is null && outcome is not (Outcome.FailedWithRequestInProgress or Outcome.PendingRequest))
        {
            return;
        }

        // Without an attempt, the request was made the day before the route.
        var requestDate = outcome == Outcome.PendingRequest
            ? route.ScheduledDate.AddHours(-5)
            : route.ScheduledDate.AddHours(14);

        routeOrder.Rescheduling = new Rescheduling
        {
            Reason = outcome == Outcome.PendingRequest ? "La calle está cerrada por obras." : "El cliente pidió otra fecha.",
            RequestDate = requestDate,
            Status = result is not null ? ReschedulingStatus.Resolved
                : outcome == Outcome.PendingRequest ? ReschedulingStatus.Pending
                : ReschedulingStatus.InProgress,
            ManualResult = result,
            ResolutionDate = result is null ? null : requestDate.AddHours(3),
            ResolverCoordinatorId = route.GeneratorCoordinatorId
        };

        if (result is not null)
        {
            routeOrder.Order.Status = result == ManualResolution.ReturnedToWarehouse ? OrderStatus.Returned : OrderStatus.Pending;
        }
    }
}
