using Smart_Routes.Infrastructure.Identity;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Smart_Routes.Domain.Constants;

using Smart_Routes.Application.DistributionCenters.Commands.Create;
using Smart_Routes.Application.DistributionCenters.Commands.AddCoveredZone;
using Smart_Routes.Application.DistributionCenters.Commands.RemoveCoveredZone;
using Smart_Routes.Application.DistributionCenters.Commands.AddLogisticsCoordinators;
using Smart_Routes.Application.DistributionCenters.Commands.RemoveLogisticsCoordinators;
using Smart_Routes.Application.DistributionCenters.Commands.AddDeliveryPersons;
using Smart_Routes.Application.DistributionCenters.Commands.RemoveDeliveryPersons;
using Smart_Routes.Application.DistributionCenters.Commands.Update;
using Smart_Routes.Application.DistributionCenters.Commands.Delete;
using Smart_Routes.Application.DistributionCenters.Queries.GetAll;
using Smart_Routes.Application.DistributionCenters.Queries.GetById;
using Smart_Routes.Application.Common.Models;

namespace Smart_Routes.Web.Endpoints;

public class DistributionCenterManagement : IEndpointGroup
{
    public static string RoutePrefix => "/api/admin/distribution-center";

    public static void Map(RouteGroupBuilder groupBuilder)
    {
        var adminOnly = new AuthorizeAttribute { Roles = Roles.Administrator };

        // The catalog is read-only for coordinators and supervisors: they need it to
        // generate routes and filter orders. Mutations stay restricted to administrators.
        var catalogReaders = new AuthorizeAttribute
        {
            Roles = $"{Roles.Administrator},{Roles.LogisticsCoordinator},{Roles.OperationsSupervisor}"
        };

        groupBuilder.MapGet(GetAll, "get-all").RequireAuthorization(catalogReaders);
        groupBuilder.MapGet(GetById, "{id:int}").RequireAuthorization(catalogReaders);

        groupBuilder.MapPost(CreateDistributionCenter, "create-distribution-center").RequireAuthorization(adminOnly);
        groupBuilder.MapPut(UpdateDistributionCenter, "{id:int}").RequireAuthorization(adminOnly);
        groupBuilder.MapDelete(DeleteDistributionCenter, "{id:int}").RequireAuthorization(adminOnly);

        groupBuilder.MapPost(AddCoveredZone, "add-covered-zone").RequireAuthorization(adminOnly);
        groupBuilder.MapDelete(RemoveCoveredZones, "remove-covered-zones").RequireAuthorization(adminOnly);

        groupBuilder.MapPost(AddLogisticsCoordinators, "add-logistics-coordinators").RequireAuthorization(adminOnly);
        groupBuilder.MapDelete(RemoveLogisticsCoordinators, "remove-logistics-coordinators").RequireAuthorization(adminOnly);

        groupBuilder.MapPost(AddDeliveryPersons, "add-delivery-persons").RequireAuthorization(adminOnly);
        groupBuilder.MapDelete(RemoveDeliveryPersons, "remove-delivery-persons").RequireAuthorization(adminOnly);
    }

    [EndpointSummary("Get all distribution centers")]
    [EndpointDescription("Returns the reduced list of distribution centers.")]
    public static async Task<Results<Ok<IEnumerable<DistributionCenterReducedDto>>, BadRequest>> GetAll(ISender sender)
    {
        var result = await sender.Send(new GetAllQuery());
        return TypedResults.Ok(result);
    }

    [EndpointSummary("Get distribution center by id")]
    [EndpointDescription("Returns the complete distribution center data with linked IDs.")]
    public static async Task<Results<Ok<DistributionCenterExtendedDto>, BadRequest>> GetById(ISender sender, int id)
    {
        var result = await sender.Send(new GetByIdQuery(id));
        return TypedResults.Ok(result);
    }

    [EndpointSummary("Create a distribution center")]
    [EndpointDescription("Creates a new Distribution Center.")]
    public static async Task<Results<Ok<int>, BadRequest>> CreateDistributionCenter(ISender sender, CreateCommand request)
    {
        var distributionCenterId = await sender.Send(request);
        return TypedResults.Ok(distributionCenterId);
    }

    [EndpointSummary("Update a distribution center")]
    [EndpointDescription("Updates the center data and replaces its covered zones.")]
    public static async Task<Results<NoContent, BadRequest>> UpdateDistributionCenter(
        ISender sender,
        int id,
        UpdateDistributionCenterBody body)
    {
        await sender.Send(new UpdateDistributionCenterCommand
        {
            Id = id,
            Name = body.Name,
            LogisticsProgram = body.LogisticsProgram,
            Latitude = body.Latitude,
            Longitude = body.Longitude,
            CoveredZoneIds = body.CoveredZoneIds ?? new List<int>()
        });
        return TypedResults.NoContent();
    }

    [EndpointSummary("Delete a distribution center")]
    [EndpointDescription("Deletes a center when it has no orders or routes. Returns 409 otherwise.")]
    public static async Task<Results<NoContent, BadRequest>> DeleteDistributionCenter(ISender sender, int id)
    {
        await sender.Send(new DeleteDistributionCenterCommand(id));
        return TypedResults.NoContent();
    }

    [EndpointSummary("Add covered zones")]
    [EndpointDescription("Adds one or more zones to a distribution center.")]
    public static async Task<Results<NoContent, BadRequest>> AddCoveredZone(ISender sender, AddCoveredZoneCommand request)
    {
        await sender.Send(request);
        return TypedResults.NoContent();
    }

    [EndpointSummary("Remove covered zones")]
    [EndpointDescription("Removes one or more zones from a distribution center.")]
    public static async Task<Results<NoContent, BadRequest>> RemoveCoveredZones(ISender sender, [FromBody] RemoveCoveredZonesCommand request)
    {
        await sender.Send(request);
        return TypedResults.NoContent();
    }

    [EndpointSummary("Add logistics coordinators")]
    [EndpointDescription("Assigns one or more logistics coordinators to a distribution center.")]
    public static async Task<Results<NoContent, BadRequest>> AddLogisticsCoordinators(ISender sender, AddLogisticsCoordinatorsCommand request)
    {
        await sender.Send(request);
        return TypedResults.NoContent();
    }

    [EndpointSummary("Remove logistics coordinators")]
    [EndpointDescription("Removes one or more logistics coordinators from a distribution center.")]
    public static async Task<Results<NoContent, BadRequest>> RemoveLogisticsCoordinators(ISender sender, [FromBody] RemoveLogisticsCoordinatorsCommand request)
    {
        await sender.Send(request);
        return TypedResults.NoContent();
    }

    [EndpointSummary("Add delivery persons")]
    [EndpointDescription("Assigns one or more delivery persons to a distribution center.")]
    public static async Task<Results<NoContent, BadRequest>> AddDeliveryPersons(ISender sender, AddDeliveryPersonsCommand request)
    {
        await sender.Send(request);
        return TypedResults.NoContent();
    }

    [EndpointSummary("Remove delivery persons")]
    [EndpointDescription("Removes one or more delivery persons from a distribution center.")]
    public static async Task<Results<NoContent, BadRequest>> RemoveDeliveryPersons(ISender sender, [FromBody] RemoveDeliveryPersonsCommand request)
    {
        await sender.Send(request);
        return TypedResults.NoContent();
    }
}

/// <summary>Cuerpo de actualización de un centro de distribución.</summary>
public sealed record UpdateDistributionCenterBody(
    string Name,
    string LogisticsProgram,
    double? Latitude,
    double? Longitude,
    IList<int>? CoveredZoneIds);
