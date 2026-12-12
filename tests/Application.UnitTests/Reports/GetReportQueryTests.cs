using Ardalis.GuardClauses;
using NUnit.Framework;
using Shouldly;
using Smart_Routes.Application.Common.Exceptions;
using Smart_Routes.Application.Reports;
using Smart_Routes.Application.Reports.Queries.GetReport;

namespace Smart_Routes.Application.UnitTests.Reports;

public class GetReportQueryTests
{
    private readonly GetReportQueryHandler _handler = new([new FakeReport()]);

    [Test]
    public async Task RowsKeepTheReportOrderAndUseTheColumnNames()
    {
        var report = await Send(new GetReportQuery());

        report.Columns.ShouldBe(["Nombre", "Valor"]);
        report.Rows.Select(r => r["Nombre"]).ShouldBe(["b", "A", "c", "d"]);
        report.TotalRows.ShouldBe(4);
    }

    [TestCase("nombre", false, new[] { "A", "b", "c", "d" })]
    [TestCase("Valor", false, new[] { "c", "b", "A", "d" })]
    [TestCase("Valor", true, new[] { "d", "A", "b", "c" })]
    public async Task RowsAreSortedByAnyColumn(string column, bool descending, string[] expected)
    {
        var report = await Send(new GetReportQuery { SortBy = column, SortDescending = descending });

        report.Rows.Select(r => (string)r["Nombre"]).ShouldBe(expected);
    }

    [Test]
    public async Task PageIsTakenAfterSortingAndKeepsTheTotal()
    {
        var report = await Send(new GetReportQuery { SortBy = "Nombre", PageNumber = 2, PageSize = 3 });

        report.Rows.ShouldHaveSingleItem()["Nombre"].ShouldBe("d");
        report.TotalRows.ShouldBe(4);
    }

    [Test]
    public async Task UnknownReportIsNotFoundAndUnknownColumnIsInvalid()
    {
        await Should.ThrowAsync<NotFoundException>(() => _handler.Handle(new GetReportQuery { ReportId = "otro" }, CancellationToken.None));
        await Should.ThrowAsync<ValidationException>(() => Send(new GetReportQuery { SortBy = "otra" }));
    }

    [Test]
    public void ValidatorChecksTheDatesAndThePage()
    {
        var validator = new GetReportQueryValidator();
        var query = new GetReportQuery { ReportId = "fake" };
        var day = new DateOnly(2026, 12, 2);

        validator.Validate(query).IsValid.ShouldBeTrue();
        validator.Validate(query with { From = day, To = day, PageNumber = 1, PageSize = 20 }).IsValid.ShouldBeTrue();
        validator.Validate(query with { From = day, To = day.AddDays(-1) }).IsValid.ShouldBeFalse();
        validator.Validate(query with { PageNumber = 2 }).IsValid.ShouldBeFalse();
        validator.Validate(query with { PageSize = 0 }).IsValid.ShouldBeFalse();
    }

    private Task<ReportDto> Send(GetReportQuery query) => _handler.Handle(query with { ReportId = "fake" }, CancellationToken.None);

    private sealed class FakeReport : IReport
    {
        public string Id => "fake";
        public string Title => "Prueba";
        public string Description => "Prueba";
        public IReadOnlyList<string> Columns => ["Nombre", "Valor"];

        // 9 and 10 would be in the wrong order if they were compared as text.
        public Task<IReadOnlyList<object[]>> GetRowsAsync(ReportFilter filter, CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<object[]>>([["b", 9], ["A", 10.5m], ["c", 2], ["d", ""]]);
    }
}
