using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http.HttpResults;
using Smart_Routes.Application.Reports.Queries.GetReport;
using Smart_Routes.Domain.Constants;

namespace Smart_Routes.Web.Endpoints;

/// <summary>Analytical reports (RF-18), all with the same table format.</summary>
public class Reports : IEndpointGroup
{
    public static string RoutePrefix => "/api/reports";

    public static void Map(RouteGroupBuilder groupBuilder)
    {
        groupBuilder.RequireAuthorization(new AuthorizeAttribute
        {
            Roles = $"{Roles.Administrator},{Roles.OperationsSupervisor},{Roles.LogisticsCoordinator}"
        });

        groupBuilder.MapGet(GetReport, "{reportId}")
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound);
    }

    [EndpointSummary("Get a report")]
    [EndpointDescription("Returns a report as columns and rows: generated-routes (RI-01), managed-orders (RI-02), validated-routes (RI-03), delivery-performance (RI-04), center-comparison (RI-05) or priority-correlation (RI-06). Coordinators only see the centers they are authorized in. Without pageSize, every row is returned.")]
    public static async Task<Ok<ReportDto>> GetReport(ISender sender, [AsParameters] GetReportQuery query)
    {
        return TypedResults.Ok(await sender.Send(query));
    }
}
