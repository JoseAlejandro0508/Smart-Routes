using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Common.Security;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Entities;


namespace Smart_Routes.Application.DistributionCenters.Commands.Create;
[Authorize(Roles = Roles.Administrator)]
public class CreateCommand : IRequest<int>
{
    public required string Name { get; init; }
    public required string LogisticProgram { get; init; }

    /// <summary>Optional latitude of the center; routes start and end here when it is known.</summary>
    public double? Latitude { get; init; }

    /// <summary>Optional longitude of the center; routes start and end here when it is known.</summary>
    public double? Longitude { get; init; }

    /// <summary>Zones the center covers from the moment it is created.</summary>
    public IList<int> CoveredZoneIds { get; init; } = new List<int>();
}
public class CreateCommandHandler:IRequestHandler<CreateCommand,int>
{
    private readonly IApplicationDbContext _context;

    public CreateCommandHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<int> Handle(CreateCommand request, CancellationToken cancellationToken)
    {
        var desiredZones = request.CoveredZoneIds.Distinct().ToList();

        if (desiredZones.Count > 0)
        {
            var existingZoneIds = await _context.Zones
                .Where(zone => desiredZones.Contains(zone.Id))
                .Select(zone => zone.Id)
                .ToListAsync(cancellationToken);

            var missingZones = desiredZones.Except(existingZoneIds).ToList();
            if (missingZones.Count > 0)
            {
                throw new NotFoundException(nameof(Zone), string.Join(", ", missingZones));
            }
        }

        if (_context.DistributionCenters.Any(dc => dc.Name == request.Name))
        {
            throw new ValidationException("Distribution Center name  already exists");
        }

        var entity = new DistributionCenter
        {
            Name = request.Name,
            LogisticsProgram = request.LogisticProgram,
            X = request.Longitude,
            Y = request.Latitude,
        };

        foreach (var zoneId in desiredZones)
        {
            entity.CoveredZones.Add(new CenterZone { ZoneId = zoneId });
        }

        _context.DistributionCenters.Add(entity);

        await _context.SaveChangesAsync(cancellationToken);
        return entity.Id;
    }
}