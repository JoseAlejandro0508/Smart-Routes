using NUnit.Framework;
using Shouldly;
using Smart_Routes.Application.Reports;

namespace Smart_Routes.Application.UnitTests.Reports;

/// <summary>Spearman's correlation coefficient used by RI-06.</summary>
public class SpearmanCorrelationTests
{
    [Test]
    public void PerfectMonotonicDataHasCoefficientOne()
    {
        var coefficient = SpearmanCorrelation.Calculate([(1m, 10m), (2m, 20m), (3m, 30m)]);

        coefficient.ShouldBe(1m);
    }

    [Test]
    public void PerfectInverseDataHasCoefficientMinusOne()
    {
        var coefficient = SpearmanCorrelation.Calculate([(1m, 30m), (2m, 20m), (3m, 10m)]);

        coefficient.ShouldBe(-1m);
    }

    [Test]
    public void TiesUseAverageRanks()
    {
        // Hand calculation: x = 1, 1, 2, 3 has ranks 1.5, 1.5, 3, 4; y = 0, 50, 50, 100 has ranks
        // 1, 2.5, 2.5, 4. The shortcut formula would give 0.85, but it is only valid without ties:
        // the Pearson correlation of the ranks is 3.75 / 4.5 = 0.83.
        var coefficient = SpearmanCorrelation.Calculate([(1m, 0m), (1m, 50m), (2m, 50m), (3m, 100m)]);

        coefficient.ShouldBe(0.83m);
    }

    [Test]
    public void AConstantVariableHasNoCorrelation()
    {
        SpearmanCorrelation.Calculate([(1m, 10m), (1m, 20m), (1m, 30m)]).ShouldBeNull();
        SpearmanCorrelation.Calculate([(1m, 10m), (2m, 10m), (3m, 10m)]).ShouldBeNull();
    }

    [Test]
    public void FewerThanTwoPairsHaveNoCorrelation()
    {
        SpearmanCorrelation.Calculate([]).ShouldBeNull();
        SpearmanCorrelation.Calculate([(1m, 10m)]).ShouldBeNull();
    }
}
