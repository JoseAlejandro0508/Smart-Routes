using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http.HttpResults;
using Smart_Routes.Application.Dashboard.Queries.GetDashboardSummary;
using Smart_Routes.Domain.Constants;

namespace Smart_Routes.Web.Endpoints;

/// <summary>Dashboard home: the operational KPIs of the authenticated user (DASH-01).</summary>
public class Dashboard : IEndpointGroup
{
    public static string RoutePrefix => "/api/dashboard";

    public static void Map(RouteGroupBuilder groupBuilder)
    {
        groupBuilder.RequireAuthorization(new AuthorizeAttribute
        {
            Roles = $"{Roles.Administrator},{Roles.OperationsSupervisor},{Roles.LogisticsCoordinator},{Roles.DeliveryPerson}"
        });

        groupBuilder.MapGet(GetSummary, "summary").ProducesProblem(StatusCodes.Status403Forbidden);
    }

    [EndpointSummary("Summary of the operational KPIs")]
    [EndpointDescription("Returns the total orders of the user's centers, the approved routes they can see and their pending and completed deliveries. Administrators and supervisors see every center, coordinators the ones they are authorized in and delivery persons their assigned centers and their own routes.")]
    public static async Task<Ok<DashboardSummaryDto>> GetSummary(ISender sender)
    {
        return TypedResults.Ok(await sender.Send(new GetDashboardSummaryQuery()));
    }
}
