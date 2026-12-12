using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http.HttpResults;
using Smart_Routes.Application.Deliveries;
using Smart_Routes.Application.Deliveries.Commands.RecordDelivery;
using Smart_Routes.Application.Deliveries.Commands.UpdateDeliveryPersonAvailability;
using Smart_Routes.Application.Deliveries.Queries.GetAssignedRoutes;
using Smart_Routes.Application.Deliveries.Queries.GetDeliveryReportsByCenter;
using Smart_Routes.Domain.Constants;

namespace Smart_Routes.Web.Endpoints;

/// <summary>Field module: the delivery person's routes, their delivery records and the reports by center.</summary>
public class Deliveries : IEndpointGroup
{
    public static string RoutePrefix => "/api/delivery";

    public static void Map(RouteGroupBuilder groupBuilder)
    {
        var deliveryPerson = new AuthorizeAttribute { Roles = Roles.DeliveryPerson };

        groupBuilder.RequireAuthorization();

        groupBuilder.MapGet(GetAssignedRoutes, "routes").RequireAuthorization(deliveryPerson);
        groupBuilder.MapPost(RecordDelivery, "routes/{routeId:int}/stops/{orderId:int}").RequireAuthorization(deliveryPerson)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);
        groupBuilder.MapPost(UpdateDeliveryPersonAvailability, "availability").RequireAuthorization(deliveryPerson)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesProblem(StatusCodes.Status400BadRequest);
        groupBuilder.MapGet(GetDeliveryReportsByCenter, "reports/by-center");
    }

    [EndpointSummary("List assigned routes for the current delivery person")]
    [EndpointDescription("Returns the approved routes of the delivery person, with their orders in visit order and whether each one was delivered on time.")]
    public static async Task<Ok<IReadOnlyList<AssignedRouteDto>>> GetAssignedRoutes(ISender sender)
    {
        return TypedResults.Ok(await sender.Send(new GetAssignedRoutesQuery()));
    }

    [EndpointSummary("Record delivery result for an order in a route")]
    [EndpointDescription("Records the only delivery attempt of the order in the route and updates the order status. Without deliveredAt, the current time is used.")]
    public static async Task<Ok<AssignedStopDto>> RecordDelivery(ISender sender, int routeId, int orderId, RecordDeliveryCommand request)
    {
        return TypedResults.Ok(await sender.Send(request with { RouteId = routeId, OrderId = orderId }));
    }

    [EndpointSummary("Update delivery person availability")]
    [EndpointDescription("Reports the delivery person's availability and last known location, and optionally the status of the stop they are serving. The change travels through the outbox and is applied to the operational store atomically.")]
    public static async Task<Results<Ok, BadRequest>> UpdateDeliveryPersonAvailability(ISender sender, UpdateDeliveryPersonAvailabilityCommand request)
    {
        await sender.Send(request);
        return TypedResults.Ok();
    }

    [EndpointSummary("Delivery reports by center")]
    [EndpointDescription("Coordinators see the centers they are authorized in and delivery persons only their own routes.")]
    public static async Task<Ok<IReadOnlyList<DeliveryCenterReportDto>>> GetDeliveryReportsByCenter(ISender sender)
    {
        return TypedResults.Ok(await sender.Send(new GetDeliveryReportsByCenterQuery()));
    }
}
