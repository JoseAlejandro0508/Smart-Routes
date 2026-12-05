using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Common.Models;
using Smart_Routes.Application.Common.Security;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Domain.Entities;

namespace Smart_Routes.Application.DistributionCenters.Queries.GetByFilter;

[Authorize]
public record GetByFilterQuery(
    int? Id,
    string? Name,
    string? LogisticsProgram,
    int? ZoneId,
    string? AuthorizedCoordinatorId,
    string? AssignedDeliveryPersonId,
    int? RouteId,
    int? OrderId) : IRequest<IEnumerable<DistributionCenterExtendedDto>>;

public class GetByFilterQueryHandler : IRequestHandler<GetByFilterQuery, IEnumerable<DistributionCenterExtendedDto>>
{
    private readonly IApplicationDbContext _context;
    private readonly IUser _user;

    public GetByFilterQueryHandler(IApplicationDbContext context, IUser user)
    {
        _context = context;
        _user = user;
    }

    public async Task<IEnumerable<DistributionCenterExtendedDto>> Handle(GetByFilterQuery request, CancellationToken cancellationToken)
    {
        IQueryable<DistributionCenter> query = _context.DistributionCenters.AsNoTracking();

        query = ApplyVisibilityFilter(query);

        if (request.Id != null)
            query = query.Where(dc => dc.Id == request.Id);
        if (!string.IsNullOrWhiteSpace(request.Name))
            query = query.Where(dc => dc.Name == request.Name);
        if (!string.IsNullOrWhiteSpace(request.LogisticsProgram))
            query = query.Where(dc => dc.LogisticsProgram == request.LogisticsProgram);
        if (request.ZoneId != null)
            query = query.Where(dc => dc.CoveredZones.Any(cz => cz.ZoneId == request.ZoneId));
        if (!string.IsNullOrWhiteSpace(request.AuthorizedCoordinatorId))
            query = query.Where(dc => dc.AuthorizedCoordinators.Any(ac => ac.CoordinatorId == request.AuthorizedCoordinatorId));
        if (!string.IsNullOrWhiteSpace(request.AssignedDeliveryPersonId))
            query = query.Where(dc => dc.AssignedDeliveryPersons.Any(dp => dp.DeliveryPersonId == request.AssignedDeliveryPersonId));
        if (request.RouteId != null)
            query = query.Where(dc => dc.Routes.Any(r => r.Id == request.RouteId));
        if (request.OrderId != null)
            query = query.Where(dc => dc.Orders.Any(o => o.Id == request.OrderId));

        return await query
            .Select(dc => new DistributionCenterExtendedDto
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
            })
            .ToListAsync(cancellationToken);
    }

    private IQueryable<DistributionCenter> ApplyVisibilityFilter(IQueryable<DistributionCenter> query)
    {
        var roles = _user.Roles ?? new List<string>();
        if (roles.Contains(Roles.Administrator))
            return query;

        var userId = _user.Id;
        if (string.IsNullOrWhiteSpace(userId))
            return query.Where(_ => false);

        var isCoordinator = roles.Contains(Roles.LogisticsCoordinator);
        var isDeliveryPerson = roles.Contains(Roles.DeliveryPerson);

        if (isCoordinator && isDeliveryPerson)
        {
            return query.Where(dc =>
                dc.AuthorizedCoordinators.Any(ac => ac.CoordinatorId == userId) ||
                dc.AssignedDeliveryPersons.Any(dp => dp.DeliveryPersonId == userId));
        }

        if (isCoordinator)
            return query.Where(dc => dc.AuthorizedCoordinators.Any(ac => ac.CoordinatorId == userId));

        if (isDeliveryPerson)
            return query.Where(dc => dc.AssignedDeliveryPersons.Any(dp => dp.DeliveryPersonId == userId));

        return query.Where(_ => false);
    }
}
