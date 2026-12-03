using System.Globalization;
using FluentValidation.Results;
using Smart_Routes.Application.Common.Security;
using Smart_Routes.Domain.Constants;
using AppValidationException = Smart_Routes.Application.Common.Exceptions.ValidationException;

namespace Smart_Routes.Application.Reports.Queries.GetReport;

/// <summary>Builds one of the analytical reports, optionally filtered, sorted and paged.</summary>
[Authorize(Roles = $"{Roles.Administrator},{Roles.OperationsSupervisor},{Roles.LogisticsCoordinator}")]
public record GetReportQuery : IRequest<ReportDto>
{
    /// <summary>Report identifier, for example generated-routes.</summary>
    public string ReportId { get; init; } = string.Empty;

    /// <summary>Only the routes of this center.</summary>
    public int? DistributionCenterId { get; init; }

    /// <summary>Only the reviews of this supervisor.</summary>
    public string? SupervisorId { get; init; }

    /// <summary>First day, included (UTC).</summary>
    public DateOnly? From { get; init; }

    /// <summary>Last day, included (UTC).</summary>
    public DateOnly? To { get; init; }

    /// <summary>Only the reviews that approved the route.</summary>
    public bool? OnlyApproved { get; init; }

    /// <summary>Only this route. Used by the reports about final routes.</summary>
    public int? RouteId { get; init; }

    /// <summary>Column to sort by; without it, the report keeps its own order.</summary>
    public string? SortBy { get; init; }

    /// <summary>Sorts from highest to lowest.</summary>
    public bool? SortDescending { get; init; }

    /// <summary>Page to return, starting at 1. Only used with <see cref="PageSize"/>.</summary>
    public int? PageNumber { get; init; }

    /// <summary>Rows per page; without it, every row is returned.</summary>
    public int? PageSize { get; init; }
}

/// <summary>A report ready to be shown as a table.</summary>
/// <param name="Id">Report identifier.</param>
/// <param name="Title">Title.</param>
/// <param name="Description">What the report contains.</param>
/// <param name="Columns">Column names, in order.</param>
/// <param name="Rows">Rows of the page; each one maps a column name to a string or a number.</param>
/// <param name="TotalRows">Number of rows in all the pages.</param>
public sealed record ReportDto(
    string Id,
    string Title,
    string Description,
    IReadOnlyList<string> Columns,
    IReadOnlyList<IReadOnlyDictionary<string, object>> Rows,
    int TotalRows);

/// <summary>Validates the dates and the page.</summary>
public class GetReportQueryValidator : AbstractValidator<GetReportQuery>
{
    public GetReportQueryValidator()
    {
        RuleFor(x => x.ReportId).NotEmpty();
        RuleFor(x => x.DistributionCenterId).GreaterThan(0);
        RuleFor(x => x.RouteId).GreaterThan(0);
        RuleFor(x => x.To)
            .GreaterThanOrEqualTo(x => x.From)
            .When(x => x.From is not null && x.To is not null)
            .WithMessage("La fecha final no puede ser anterior a la inicial.");
        RuleFor(x => x.PageNumber).GreaterThan(0);
        RuleFor(x => x.PageSize).InclusiveBetween(1, 500);
        RuleFor(x => x.PageSize)
            .NotNull()
            .When(x => x.PageNumber is not null)
            .WithMessage("Indica el tamaño de página.");
    }
}

/// <summary>Finds the report by its identifier and applies the order and the page to its rows.</summary>
public class GetReportQueryHandler : IRequestHandler<GetReportQuery, ReportDto>
{
    private readonly IEnumerable<IReport> _reports;

    /// <summary>Creates the handler with every registered report.</summary>
    public GetReportQueryHandler(IEnumerable<IReport> reports)
    {
        _reports = reports;
    }

    /// <inheritdoc />
    public async Task<ReportDto> Handle(GetReportQuery request, CancellationToken cancellationToken)
    {
        var report = _reports.FirstOrDefault(r => r.Id == request.ReportId)
            ?? throw new NotFoundException(request.ReportId, "Report");

        var sortColumn = FindSortColumn(report, request.SortBy);

        var rows = await report.GetRowsAsync(
            new ReportFilter(request.DistributionCenterId, request.SupervisorId, request.From, request.To, request.OnlyApproved ?? false, request.RouteId),
            cancellationToken);

        IEnumerable<object[]> result = rows;

        if (sortColumn is { } column)
        {
            result = request.SortDescending == true
                ? result.OrderByDescending(row => row[column], CellComparer.Instance)
                : result.OrderBy(row => row[column], CellComparer.Instance);
        }

        if (request.PageSize is { } pageSize)
        {
            result = result.Skip(((request.PageNumber ?? 1) - 1) * pageSize).Take(pageSize);
        }

        return new ReportDto(
            report.Id,
            report.Title,
            report.Description,
            report.Columns,
            result.Select(row => ToDictionary(report.Columns, row)).ToList(),
            rows.Count);
    }

    private static int? FindSortColumn(IReport report, string? sortBy)
    {
        if (string.IsNullOrWhiteSpace(sortBy))
        {
            return null;
        }

        for (var i = 0; i < report.Columns.Count; i++)
        {
            if (string.Equals(report.Columns[i], sortBy, StringComparison.OrdinalIgnoreCase))
            {
                return i;
            }
        }

        throw new AppValidationException(new[]
        {
            new ValidationFailure(nameof(GetReportQuery.SortBy), $"El reporte no tiene la columna «{sortBy}».")
        });
    }

    private static Dictionary<string, object> ToDictionary(IReadOnlyList<string> columns, object[] row) =>
        columns.Select((column, i) => (column, cell: row[i])).ToDictionary(x => x.column, x => x.cell);

    /// <summary>Compares numbers by value and texts alphabetically; an empty text goes after the numbers.</summary>
    private sealed class CellComparer : IComparer<object>
    {
        public static readonly CellComparer Instance = new();

        public int Compare(object? x, object? y) => (x, y) switch
        {
            (string a, string b) => string.Compare(a, b, StringComparison.InvariantCultureIgnoreCase),
            (string, _) => 1,
            (_, string) => -1,
            _ => Convert.ToDecimal(x, CultureInfo.InvariantCulture).CompareTo(Convert.ToDecimal(y, CultureInfo.InvariantCulture))
        };
    }
}
