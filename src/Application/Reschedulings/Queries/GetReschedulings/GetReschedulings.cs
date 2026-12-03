using Smart_Routes.Application.Common.Interfaces;
using Smart_Routes.Application.Common.Security;
using Smart_Routes.Domain.Constants;

namespace Smart_Routes.Application.Reschedulings.Queries.GetReschedulings;

/// <summary>
/// Lists the rescheduling requests. Administrators and supervisors see all of them, coordinators
/// the ones they must resolve, and delivery persons the ones of their routes.
/// </summary>
[Authorize]
public record GetReschedulingsQuery : IRequest<IReadOnlyList<ReschedulingDto>>;

/// <summary>Filters the requests by the role of the user, newest first.</summary>
public class GetReschedulingsQueryHandler : IRequestHandler<GetReschedulingsQuery, IReadOnlyList<ReschedulingDto>>
{
    private readonly IApplicationDbContext _context;
    private readonly IUser _user;
    private readonly IIdentityService _identityService;

    /// <summary>Creates the handler.</summary>
    public GetReschedulingsQueryHandler(IApplicationDbContext context, IUser user, IIdentityService identityService)
    {
        _context = context;
        _user = user;
        _identityService = identityService;
    }

    /// <inheritdoc />
    public async Task<IReadOnlyList<ReschedulingDto>> Handle(GetReschedulingsQuery request, CancellationToken cancellationToken)
    {
        var query = _context.Reschedulings
            .AsNoTracking()
            .Include(r => r.RouteOrder).ThenInclude(ro => ro.Order)
            .AsQueryable();

        if (!HasRole(Roles.Administrator) && !HasRole(Roles.OperationsSupervisor))
        {
            query = query.Where(r => r.ResolverCoordinatorId == _user.Id || r.RouteOrder.Route.DeliveryPersonId == _user.Id);
        }

        var reschedulings = await query
            .OrderByDescending(r => r.RequestDate)
            .ToListAsync(cancellationToken);

        var names = await _identityService.GetFullNamesAsync(
            reschedulings.Select(r => r.ResolverCoordinatorId).Distinct().ToList(), cancellationToken);

        return reschedulings
            .Select(r => ReschedulingDto.From(r, r.RouteOrder.Order, names))
            .ToList();
    }

    private bool HasRole(string role) => _user.Roles?.Contains(role) ?? false;
}
