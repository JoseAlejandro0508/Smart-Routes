using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http.HttpResults;
using Smart_Routes.Application.Reschedulings;
using Smart_Routes.Application.Reschedulings.Commands.CreateRescheduling;
using Smart_Routes.Application.Reschedulings.Commands.ResolveRescheduling;
using Smart_Routes.Application.Reschedulings.Queries.GetReschedulings;
using Smart_Routes.Domain.Constants;

namespace Smart_Routes.Web.Endpoints;

/// <summary>Rescheduling requests: the delivery person creates them and the chosen coordinator resolves them.</summary>
public class Reschedulings : IEndpointGroup
{
    public static string RoutePrefix => "/api/reschedulings";

    public static void Map(RouteGroupBuilder groupBuilder)
    {
        groupBuilder.RequireAuthorization();

        groupBuilder.MapGet(List, "");
        groupBuilder.MapPost(Create, "").RequireAuthorization(new AuthorizeAttribute { Roles = Roles.DeliveryPerson })
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);
        groupBuilder.MapPost(Resolve, "{id:int}/resolve").RequireAuthorization(new AuthorizeAttribute { Roles = Roles.LogisticsCoordinator })
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);
    }

    [EndpointSummary("List rescheduling requests")]
    [EndpointDescription("Delivery persons see the requests of their routes, coordinators the ones assigned to them, and administrators and supervisors all of them.")]
    public static async Task<Ok<IReadOnlyList<ReschedulingDto>>> List(ISender sender)
    {
        return TypedResults.Ok(await sender.Send(new GetReschedulingsQuery()));
    }

    [EndpointSummary("Create a rescheduling request")]
    [EndpointDescription("Only one request per order in a route. The coordinator must be authorized in the center of the route.")]
    public static async Task<Created<ReschedulingDto>> Create(ISender sender, CreateReschedulingCommand request)
    {
        var rescheduling = await sender.Send(request);
        return TypedResults.Created($"/api/reschedulings/{rescheduling.Id}", rescheduling);
    }

    [EndpointSummary("Resolve a rescheduling request")]
    [EndpointDescription("Reassigned and Rescheduled make the order available for other routes; ReturnedToWarehouse marks it as returned.")]
    public static async Task<Ok<ReschedulingDto>> Resolve(ISender sender, int id, ResolveReschedulingCommand request)
    {
        return TypedResults.Ok(await sender.Send(request with { Id = id }));
    }
}
