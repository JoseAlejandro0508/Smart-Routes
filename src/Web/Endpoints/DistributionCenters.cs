
using Microsoft.AspNetCore.Http.HttpResults;

using Smart_Routes.Application.DistributionCenters.Queries.GetByFilter;

using Smart_Routes.Application.Common.Models;

namespace Smart_Routes.Web.Endpoints;

public class DistributionCenter : IEndpointGroup
{
    public static string RoutePrefix => "/api/distribution-center";

    public static void Map(RouteGroupBuilder groupBuilder)
    {
        groupBuilder.RequireAuthorization();

        groupBuilder.MapGet(GetByFilter, "get-by-filter");

    }

    [EndpointSummary("Get all distribution that satisgace the filters")]
    [EndpointDescription("Returns the extended list of distribution centers.")]
    public static async Task<Results<Ok<IEnumerable<DistributionCenterExtendedDto>>, BadRequest>> GetByFilter(ISender sender, [AsParameters] GetByFilterQuery filterQuery)
    {
        var result = await sender.Send(filterQuery);
        return TypedResults.Ok(result);
    }
}
