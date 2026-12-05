
using Microsoft.AspNetCore.Http.HttpResults;

using Smart_Routes.Application.Common.Models;
using Smart_Routes.Application.DistributionCenters.Queries.GetByFilter;

namespace Smart_Routes.Web.Endpoints;

public class DistributionCenter : IEndpointGroup
{
    public static string RoutePrefix => "/api/distribution-center";

    public static void Map(RouteGroupBuilder groupBuilder)
    {
        groupBuilder.RequireAuthorization();

        groupBuilder.MapGet(GetByFilter, "get-by-filter");
    }

    [EndpointSummary("Get distribution centers by filter")]
    [EndpointDescription("Returns distribution centers that satisfy the provided filters. Results are automatically scoped to the authenticated user (admin: all; coordinator: authorized centers; delivery person: assigned centers).")]
    public static async Task<Results<Ok<IEnumerable<DistributionCenterExtendedDto>>, BadRequest>> GetByFilter(ISender sender, [AsParameters] GetByFilterQuery filterQuery)
    {
        var result = await sender.Send(filterQuery);
        return TypedResults.Ok(result);
    }
}
