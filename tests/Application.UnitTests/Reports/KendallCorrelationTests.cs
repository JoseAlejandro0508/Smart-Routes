using NUnit.Framework;
using Shouldly;
using Smart_Routes.Application.Reports;

namespace Smart_Routes.Application.UnitTests.Reports;

/// <summary>Kendall's τb reported next to Spearman's ρ by RI-06.</summary>
public class KendallCorrelationTests
{
    [Test]
    public void PerfectMonotonicDataHasCoefficientOne()
    {
        var coefficient = KendallCorrelation.Calculate([(1m, 10m), (2m, 20m), (3m, 30m)]);

        coefficient.ShouldBe(1m);
    }

    [Test]
    public void PerfectInverseDataHasCoefficientMinusOne()
    {
        var coefficient = KendallCorrelation.Calculate([(1m, 30m), (2m, 20m), (3m, 10m)]);

        coefficient.ShouldBe(-1m);
    }

    [Test]
    public void TiesAreCorrectedInTheDenominator()
    {
        // Hand calculation: 4 concordant pairs and no discordant one. x = 1, 1, 2, 3 has one tied
        // pair and y = 0, 50, 50, 100 has another one, so with n0 = 6:
        // τb = 4 / √((6 - 1)(6 - 1)) = 0.8.
        var coefficient = KendallCorrelation.Calculate([(1m, 0m), (1m, 50m), (2m, 50m), (3m, 100m)]);

        coefficient.ShouldBe(0.8m);
    }

    [Test]
    public void AConstantVariableHasNoCorrelation()
    {
        KendallCorrelation.Calculate([(1m, 10m), (1m, 20m), (1m, 30m)]).ShouldBeNull();
        KendallCorrelation.Calculate([(1m, 10m), (2m, 10m), (3m, 10m)]).ShouldBeNull();
    }

    [Test]
    public void FewerThanTwoPairsHaveNoCorrelation()
    {
        KendallCorrelation.Calculate([]).ShouldBeNull();
        KendallCorrelation.Calculate([(1m, 10m)]).ShouldBeNull();
    }
}
