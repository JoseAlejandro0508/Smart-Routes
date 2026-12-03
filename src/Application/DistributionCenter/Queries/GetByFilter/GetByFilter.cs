using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Common.Models;
using Smart_Routes.Application.Common.Security;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Entities;

namespace Smart_Routes.Application.DistributionCenters.Queries.GetByFilter;

[Authorize]
public record GetByFilterQuery(int? Id, string? Name, string? LogisticsProgram, int? ZoneId, string? AuthorizedCoordinatorId, string? AssignedDeliveryPersonId, int? RouteId, int? OrderId) : IRequest<IEnumerable<DistributionCenterExtendedDto>>;

public class GetByFilterQueryHandler : IRequestHandler<GetByFilterQuery, IEnumerable<DistributionCenterExtendedDto>>
{
    private readonly IApplicationDbContext _context;

    public GetByFilterQueryHandler(IApplicationDbContext context)
    {
        _context = context;

    }

    public async Task<IEnumerable<DistributionCenterExtendedDto>> Handle(GetByFilterQuery request, CancellationToken cancellationToken)
    {
        IQueryable<DistributionCenter> query = _context.DistributionCenters.AsNoTracking()
        .Include(dc => dc.AssignedDeliveryPersons)
        .Include(dc => dc.AuthorizedCoordinators)
        .Include(dc => dc.CoveredZones)
        .Include(dc => dc.Orders)
        .Include(dc => dc.Routes);
        if (request.Id != null) query = query.Where(dc => dc.Id == request.Id);
        if (!string.IsNullOrWhiteSpace(request.Name)) query = query.Where(dc => dc.Name == request.Name);
        if (!string.IsNullOrWhiteSpace(request.LogisticsProgram)) query = query.Where(dc => dc.LogisticsProgram == request.LogisticsProgram);
        if (request.ZoneId != null) query = query.Where(dc => dc.CoveredZones.Any(cz => cz.ZoneId == request.ZoneId));
        if (!string.IsNullOrWhiteSpace(request.AuthorizedCoordinatorId)) query = query.Where(dc => dc.AuthorizedCoordinators.Any(ac => ac.CoordinatorId == request.AuthorizedCoordinatorId));
        if (!string.IsNullOrWhiteSpace(request.AssignedDeliveryPersonId)) query = query.Where(dc => dc.AssignedDeliveryPersons.Any(dp => dp.DeliveryPersonId == request.AssignedDeliveryPersonId));
        if (request.RouteId != null) query = query.Where(dc => dc.Routes.Any(r => r.Id == request.RouteId));
        if (request.OrderId != null) query = query.Where(dc => dc.Orders.Any(o => o.Id == request.OrderId));

        var distributionCenter = await query.ToListAsync(cancellationToken: cancellationToken);
        if (distributionCenter == null)
        {
            throw new NotFoundException(nameof(DistributionCenter), "No se encontraron centros de distribución con los filtros proporcionados.");
        }
        var response = distributionCenter.Select(dc => new DistributionCenterExtendedDto
        {
            Id = dc.Id,
            Name = dc.Name,
            LogisticsProgram = dc.LogisticsProgram,
            Latitude = dc.Y,
            Longitude = dc.X,
            AssignedDeliveryPersons = dc.AssignedDeliveryPersons.Select(dp => dp.DeliveryPersonId).ToList(),
            AuthorizedCoordinators = dc.AuthorizedCoordinators.Select(ac => ac.CoordinatorId).ToList(),
            CoveredZones = dc.CoveredZones.Select(cz => cz.ZoneId).ToList(),
            Orders = dc.Orders.Select(o => o.Id).ToList(),
            Routes = dc.Routes.Select(r => r.Id).ToList()
        }).ToList();
        return response;
    }
}