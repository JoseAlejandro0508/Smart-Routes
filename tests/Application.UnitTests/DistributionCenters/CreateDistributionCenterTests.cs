using Ardalis.GuardClauses;
using Microsoft.EntityFrameworkCore;
using NUnit.Framework;
using Shouldly;
using Smart_Routes.Application.DistributionCenters.Commands.Create;
using Smart_Routes.Domain.Entities;
using Smart_Routes.Infrastructure.Data;

namespace Smart_Routes.Application.UnitTests.DistributionCenters;

/// <summary>
/// R-07: creating a distribution center can persist its covered zones in the same call and returns
/// the identifier of the new center.
/// </summary>
public class CreateDistributionCenterTests
{
    private ApplicationDbContext _context = null!;

    [SetUp]
    public void SetUp()
    {
        _context = new ApplicationDbContext(new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options);

        _context.Zones.AddRange(
            new Zone { Id = 1, Name = "Centro" },
            new Zone { Id = 2, Name = "Vedado" });
        _context.SaveChanges();
        _context.ChangeTracker.Clear();
    }

    [TearDown]
    public void TearDown() => _context.Dispose();

    [Test]
    public async Task HandleReturnsTheNewIdAndSavesTheCoveredZones()
    {
        var id = await Create(new CreateCommand
        {
            Name = "Centro Nuevo",
            LogisticProgram = "Urbano",
            CoveredZoneIds = [1, 2, 2]
        });

        id.ShouldBeGreaterThan(0);

        var center = await _context.DistributionCenters
            .Include(entity => entity.CoveredZones)
            .SingleAsync(entity => entity.Id == id);

        center.Name.ShouldBe("Centro Nuevo");
        center.CoveredZones.Select(link => link.ZoneId).OrderBy(zoneId => zoneId).ShouldBe([1, 2]);
    }

    [Test]
    public async Task HandleCreatesTheCenterWithoutZones()
    {
        var id = await Create(new CreateCommand { Name = "Sin zonas", LogisticProgram = "Urbano" });

        id.ShouldBeGreaterThan(0);
        (await _context.DistributionCenters.CountAsync()).ShouldBe(1);
        (await _context.CenterZones.CountAsync()).ShouldBe(0);
    }

    [Test]
    public async Task HandleRejectsAZoneThatDoesNotExist()
    {
        await Should.ThrowAsync<NotFoundException>(() => Create(new CreateCommand
        {
            Name = "Centro Nuevo",
            LogisticProgram = "Urbano",
            CoveredZoneIds = [1, 99]
        }));

        (await _context.DistributionCenters.CountAsync()).ShouldBe(0);
    }

    [Test]
    public async Task HandleRejectsADuplicateName()
    {
        await Create(new CreateCommand { Name = "Centro Nuevo", LogisticProgram = "Urbano" });

        await Should.ThrowAsync<FluentValidation.ValidationException>(() =>
            Create(new CreateCommand { Name = "Centro Nuevo", LogisticProgram = "Otro" }));

        (await _context.DistributionCenters.CountAsync()).ShouldBe(1);
    }

    private Task<int> Create(CreateCommand command) =>
        new CreateCommandHandler(_context).Handle(command, CancellationToken.None);
}
