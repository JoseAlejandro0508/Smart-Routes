namespace Smart_Routes.Application.Reports;

/// <summary>
/// One of the analytical reports (RF-18). Each report is a strategy: to add one, implement this
/// interface and register it in the dependency injection.
/// </summary>
public interface IReport
{
    /// <summary>Identifier used in the URL.</summary>
    string Id { get; }

    /// <summary>Title shown to the user.</summary>
    string Title { get; }

    /// <summary>What the report contains.</summary>
    string Description { get; }

    /// <summary>Column names, in order. Every row has a value for each one.</summary>
    IReadOnlyList<string> Columns { get; }

    /// <summary>Reads the rows in the default order of the report.</summary>
    /// <returns>One array per row, with its cells in the order of <see cref="Columns"/>. A cell is a string or a number.</returns>
    Task<IReadOnlyList<object[]>> GetRowsAsync(ReportFilter filter, CancellationToken cancellationToken);
}

/// <summary>Filters of the reports. Each report uses the ones that apply to it.</summary>
/// <param name="DistributionCenterId">Only the routes of this center.</param>
/// <param name="SupervisorId">Only the reviews of this supervisor.</param>
/// <param name="From">First day, included (UTC).</param>
/// <param name="To">Last day, included (UTC).</param>
/// <param name="OnlyApproved">Only the reviews that approved the route.</param>
/// <param name="RouteId">Only this route.</param>
public sealed record ReportFilter(
    int? DistributionCenterId = null,
    string? SupervisorId = null,
    DateOnly? From = null,
    DateOnly? To = null,
    bool OnlyApproved = false,
    int? RouteId = null)
{
    /// <summary>Start of the first day.</summary>
    public DateTimeOffset? FromInstant => From is null ? null : new DateTimeOffset(From.Value, TimeOnly.MinValue, TimeSpan.Zero);

    /// <summary>Start of the day after the last one, so the last day is complete.</summary>
    public DateTimeOffset? ToInstant => To is null ? null : new DateTimeOffset(To.Value, TimeOnly.MinValue, TimeSpan.Zero).AddDays(1);
}
