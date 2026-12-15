using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Infrastructure.Identity;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Smart_Routes.Infrastructure.Data;

public static class InitialiserExtensions
{
    public static async Task InitialiseDatabaseAsync(this WebApplication app)
    {
        using var scope = app.Services.CreateScope();

        var initialiser = scope.ServiceProvider.GetRequiredService<ApplicationDbContextInitialiser>();

        await initialiser.InitialiseAsync();
        await initialiser.SeedAsync();
    }
}

public class ApplicationDbContextInitialiser
{
    private readonly ILogger<ApplicationDbContextInitialiser> _logger;
    private readonly ApplicationDbContext _context;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly RoleManager<IdentityRole> _roleManager;
    private readonly IUserStore<ApplicationUser> _userStore;
    private readonly TimeProvider _timeProvider;

    public ApplicationDbContextInitialiser(ILogger<ApplicationDbContextInitialiser> logger, ApplicationDbContext context, UserManager<ApplicationUser> userManager, RoleManager<IdentityRole> roleManager, IUserStore<ApplicationUser> userStore, TimeProvider timeProvider)
    {
        _logger = logger;
        _context = context;
        _userManager = userManager;
        _roleManager = roleManager;
        _userStore = userStore;
        _timeProvider = timeProvider;
    }

    public async Task InitialiseAsync()
    {
        try
        {
            // Applies the pending migrations and keeps the data between runs.
            // Recreating the database on every start (EnsureDeleted + EnsureCreated) lost all data
            // and skipped the migrations, so the schema used in development was not the one deployed.
            await _context.Database.MigrateAsync();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "An error occurred while initialising the database.");
            throw;
        }
    }

    public async Task SeedAsync()
    {
        try
        {
            await TrySeedAsync();
            await SeedDemoDataAsync();
            await SeedSampleDataAsync();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "An error occurred while seeding the database.");
            throw;
        }
    }

    public async Task TrySeedAsync()
    {

        // Default roles
        var RoleList = new List<IdentityRole>
        {
            new IdentityRole(Roles.Administrator),
            new IdentityRole(Roles.LogisticsCoordinator),
            new IdentityRole(Roles.OperationsSupervisor),
            new IdentityRole(Roles.DeliveryPerson)
        };
        foreach (var role in RoleList)
        {
            if (_roleManager.Roles.All(r => r.Name != role.Name))
            {
                await _roleManager.CreateAsync(role);
            }

        }


        // Default users
        var administrator = new ApplicationUser { UserName = "administrator@localhost", Email = "administrator@localhost.dev" };

        if (_userManager.Users.All(u => u.UserName != administrator.UserName))
        {
            await _userManager.CreateAsync(administrator, "Administrator1!");
            if (!string.IsNullOrWhiteSpace(Roles.Administrator))
            {
         
                await _userManager.AddToRolesAsync(administrator, new[] { Roles.Administrator });
            }
        }
    }

    private async Task SeedDemoDataAsync()
    {
        var ana = await EnsureUserAsync("Ana", "Demo", "ana@demo.dev", "Password123!", Roles.LogisticsCoordinator);
        var carlos = await EnsureUserAsync("Carlos", "Demo", "carlos@demo.dev", "Password123!", Roles.Administrator);
        var sofia = await EnsureUserAsync("Sofía", "Demo", "sofia@demo.dev", "Password123!", Roles.OperationsSupervisor);
        var marco = await EnsureUserAsync("Marco", "Demo", "marco@demo.dev", "Password123!", Roles.DeliveryPerson);

        // Real administrator for local administration: verified account with a phone, so signing in
        // asks for an SMS code. The code is printed in the backend log / shown on screen in local mode.
        var admin = await EnsureUserAsync("Admin", "Smart Routes", "admin@smartroutes.dev", "Admin123!", Roles.Administrator);
        await EnsureSmsSecondFactorAsync(admin, "+525500000001");

        // 2FA demo (R-13): Sofía has an authenticator with a fixed, documented key, so a demo can
        // generate its TOTP code with any authenticator app (see the README).
        await EnableTwoFactorAsync(sofia);

        foreach (var administrator in new[] { carlos, admin })
        {
            if (!_context.Administrators.Any(profile => profile.Id == administrator.Id))
            {
                _context.Administrators.Add(new Administrator { Id = administrator.Id, AccessLevel = AdminAccessLevels.Total });
            }
        }

        if (!_context.LogisticsCoordinators.Any(profile => profile.Id == ana.Id))
        {
            _context.LogisticsCoordinators.Add(new LogisticsCoordinator { Id = ana.Id, Specialty = "Coordinación urbana" });
        }

        if (!_context.OperationsSupervisors.Any(profile => profile.Id == sofia.Id))
        {
            _context.OperationsSupervisors.Add(new OperationsSupervisor { Id = sofia.Id, ControlArea = "Centro Habana" });
        }

        if (!_context.DeliveryPersons.Any(profile => profile.Id == marco.Id))
        {
            _context.DeliveryPersons.Add(new DeliveryPerson
            {
                Id = marco.Id,
                DateOfBirth = new DateOnly(1995, 5, 20),
                Fleet = "Flota Centro"
            });
        }

        await _context.SaveChangesAsync();

        if (await _context.Zones.AnyAsync())
        {
            return;
        }

        var centro = new Zone { Name = "Centro" };
        var vedado = new Zone { Name = "Vedado" };
        var plaza = new Zone { Name = "Plaza" };
        _context.Zones.AddRange(centro, vedado, plaza);
        await _context.SaveChangesAsync();

        var center = new DistributionCenter
        {
            Name = "Centro Habana",
            LogisticsProgram = "Programa urbano",
            X = -82.374,
            Y = 23.132
        };
        center.CoveredZones.Add(new CenterZone { ZoneId = centro.Id });
        center.CoveredZones.Add(new CenterZone { ZoneId = vedado.Id });
        center.CoveredZones.Add(new CenterZone { ZoneId = plaza.Id });
        _context.DistributionCenters.Add(center);
        await _context.SaveChangesAsync();

        _context.CoordinatorCenters.Add(new CoordinatorCenter { CoordinatorId = ana.Id, DistributionCenterId = center.Id });
        _context.DeliveryPersonCenters.Add(new DeliveryPersonCenter { DeliveryPersonId = marco.Id, DistributionCenterId = center.Id });
        await _context.SaveChangesAsync();

        var stopCentro = new Stop { Address = "Calle 23 #456", ZoneId = centro.Id, X = -82.381, Y = 23.136 };
        var stopVedado = new Stop { Address = "Avenida 5ta #120", ZoneId = vedado.Id, X = -82.389, Y = 23.128 };
        var stopPlaza = new Stop { Address = "Calle 12 #78", ZoneId = plaza.Id, X = -82.395, Y = 23.125 };
        _context.Stops.AddRange(stopCentro, stopVedado, stopPlaza);
        await _context.SaveChangesAsync();

        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var orders = new[]
        {
            new Order
            {
                Description = "Paquete de repuestos",
                DeliveryType = DeliveryType.Parcel,
                Priority = OrderPriority.Urgent,
                WeightKg = 4.5m,
                EntryDate = today,
                DeadlineAt = DateTimeOffset.UtcNow.AddDays(1),
                EntryCoordinatorId = ana.Id,
                DistributionCenterId = center.Id,
                StopId = stopCentro.Id
            },
            new Order
            {
                Description = "Documentos de contrato",
                DeliveryType = DeliveryType.Documents,
                Priority = OrderPriority.Medium,
                WeightKg = 0.3m,
                EntryDate = today,
                DeadlineAt = DateTimeOffset.UtcNow.AddDays(2),
                EntryCoordinatorId = ana.Id,
                DistributionCenterId = center.Id,
                StopId = stopVedado.Id
            },
            new Order
            {
                Description = "Productos refrigerados",
                DeliveryType = DeliveryType.Perishable,
                Priority = OrderPriority.Urgent,
                WeightKg = 8.2m,
                EntryDate = today,
                DeadlineAt = DateTimeOffset.UtcNow.AddDays(1),
                EntryCoordinatorId = ana.Id,
                DistributionCenterId = center.Id,
                StopId = stopPlaza.Id
            }
        };
        _context.Orders.AddRange(orders);
        await _context.SaveChangesAsync();

        var criterion = new BalanceCriterion
        {
            Name = "Equilibrio base",
            Description = "Criterio predefinido de equilibrio por tipo de entrega."
        };
        criterion.Parameters.Add(new BalanceParameter
        {
            Name = "Proporción de paquetería",
            Metric = BalanceMetric.DeliveryTypeProportion,
            Operator = ComparisonOperator.GreaterThanOrEqual,
            TargetDeliveryType = DeliveryType.Parcel,
            AppliedValue = 0.4m
        });
        criterion.Parameters.Add(new BalanceParameter
        {
            Name = "Cobertura de zonas",
            Metric = BalanceMetric.ZoneCount,
            Operator = ComparisonOperator.GreaterThanOrEqual,
            AppliedValue = 3m
        });
        _context.BalanceCriteria.Add(criterion);
        await _context.SaveChangesAsync();

        var route = new Route
        {
            // Today, so the demo delivery person can record its deliveries.
            ScheduledDate = new DateTimeOffset(DateTime.UtcNow.Date, TimeSpan.Zero),
            GeneratorCoordinatorId = ana.Id,
            DistributionCenterId = center.Id,
            DeliveryPersonId = marco.Id,
            BalanceCriterionId = criterion.Id
        };
        foreach (var order in orders)
        {
            route.RouteOrders.Add(new RouteOrder { OrderId = order.Id });
            // An order inside a route is no longer pending, so the generator does not take it again.
            order.Status = OrderStatus.InRoute;
        }
        route.RouteStops.Add(new RouteStop { StopId = stopCentro.Id, VisitOrder = 1 });
        route.RouteStops.Add(new RouteStop { StopId = stopVedado.Id, VisitOrder = 2 });
        route.RouteStops.Add(new RouteStop { StopId = stopPlaza.Id, VisitOrder = 3 });
        _context.Routes.Add(route);
        await _context.SaveChangesAsync();

        route.Reviews.Add(new Review
        {
            Decision = ReviewDecision.Approved,
            Observations = "Criterios cumplidos",
            SupervisorId = sofia.Id,
            BalanceCriterioId = criterion.Id
        });

        // Saved first: a delivery cannot be earlier than the review that approved the route.
        await _context.SaveChangesAsync();

        var delivered = route.RouteOrders.First(routeOrder => routeOrder.OrderId == orders[1].Id);
        delivered.DeliveryRecord = new DeliveryRecord
        {
            DeliveredAt = DateTimeOffset.UtcNow,
            Result = DeliveryResult.Successful,
            Observations = "Recibido en recepción"
        };
        orders[1].Status = OrderStatus.Delivered;

        await _context.SaveChangesAsync();
    }

    /// <summary>Adds more users, centers, orders and finished routes to the basic demo data.</summary>
    private async Task SeedSampleDataAsync()
    {
        var ana = await EnsureUserAsync("Ana", "Demo", "ana@demo.dev", "Password123!", Roles.LogisticsCoordinator);
        var pedro = await EnsureUserAsync("Pedro", "Demo", "pedro@demo.dev", "Password123!", Roles.LogisticsCoordinator);
        var sofia = await EnsureUserAsync("Sofía", "Demo", "sofia@demo.dev", "Password123!", Roles.OperationsSupervisor);
        var raul = await EnsureUserAsync("Raúl", "Demo", "raul@demo.dev", "Password123!", Roles.OperationsSupervisor);
        var marco = await EnsureUserAsync("Marco", "Demo", "marco@demo.dev", "Password123!", Roles.DeliveryPerson);
        var laura = await EnsureUserAsync("Laura", "Demo", "laura@demo.dev", "Password123!", Roles.DeliveryPerson);
        var diego = await EnsureUserAsync("Diego", "Demo", "diego@demo.dev", "Password123!", Roles.DeliveryPerson);
        var elena = await EnsureUserAsync("Elena", "Demo", "elena@demo.dev", "Password123!", Roles.DeliveryPerson);

        var users = new SampleUsers(ana.Id, pedro.Id, sofia.Id, raul.Id, marco.Id, laura.Id, diego.Id, elena.Id);
        await new SampleDataSeeder(_context, users, _timeProvider.GetUtcNow()).SeedAsync();
    }

    /// <summary>Authenticator key of the 2FA demo user; it is documented in the README.</summary>
    public const string DemoAuthenticatorKey = "JBSWY3DPEHPK3PXP";

    /// <summary>
    /// Turns on the second factor of a demo user with a fixed key, so the TOTP code can be
    /// generated in a demo without scanning a QR code.
    /// </summary>
    private async Task EnableTwoFactorAsync(ApplicationUser user)
    {
        if (await _userManager.GetTwoFactorEnabledAsync(user))
        {
            return;
        }

        // The store API is the one the authenticator provider reads, so the key is stored where
        // UserManager.GetAuthenticatorKeyAsync looks for it.
        if (_userStore is IUserAuthenticatorKeyStore<ApplicationUser> authenticatorKeys)
        {
            await authenticatorKeys.SetAuthenticatorKeyAsync(user, DemoAuthenticatorKey, CancellationToken.None);
        }

        await _userManager.SetTwoFactorEnabledAsync(user, true);
    }

    /// <summary>
    /// Leaves the account verified and with a phone, so the login asks for a one-time SMS code.
    /// </summary>
    private async Task EnsureSmsSecondFactorAsync(ApplicationUser user, string phoneNumber)
    {
        user.EmailConfirmed = true;
        user.PhoneNumber = phoneNumber;
        user.PhoneNumberConfirmed = true;
        user.SmsTwoFactorEnabled = true;

        var result = await _userManager.UpdateAsync(user);
        if (!result.Succeeded)
        {
            throw new InvalidOperationException(
                $"No se pudo configurar el segundo factor SMS de {user.Email}: {string.Join("; ", result.Errors.Select(error => error.Description))}");
        }
    }

    private async Task<ApplicationUser> EnsureUserAsync(string firstName, string lastName, string email, string password, string role)
    {
        var user = await _userManager.FindByEmailAsync(email);
        if (user is null)
        {
            user = new ApplicationUser
            {
                UserName = email,
                Email = email,
                EmailConfirmed = true,
                FirstName = firstName,
                LastName = lastName
            };

            var result = await _userManager.CreateAsync(user, password);
            if (!result.Succeeded)
            {
                throw new InvalidOperationException(
                    $"No se pudo crear el usuario demo {email}: {string.Join("; ", result.Errors.Select(error => error.Description))}");
            }
        }

        if (!await _userManager.IsInRoleAsync(user, role))
        {
            await _userManager.AddToRoleAsync(user, role);
        }

        // Los usuarios demo ya están verificados y documentados para entrar sin código: se marcan
        // como usados para que el "primer inicio de sesión" no les pida verificación.
        if (user.LastLoginAt is null)
        {
            user.LastLoginAt = _timeProvider.GetUtcNow();
            await _userManager.UpdateAsync(user);
        }

        return user;
    }
}
