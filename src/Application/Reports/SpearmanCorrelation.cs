namespace Smart_Routes.Application.Reports;

/// <summary>
/// Spearman's rank correlation coefficient, used by the priority and performance report (RI-06).
/// It measures how well the relation between two variables can be described by a monotonic function.
/// </summary>
public static class SpearmanCorrelation
{
    /// <summary>
    /// Calculates the coefficient over a set of observations. Equal values share the average of the
    /// ranks they occupy, so ties are supported.
    /// </summary>
    /// <param name="pairs">Observations; each one has the two values to correlate.</param>
    /// <returns>
    /// The coefficient rounded to two decimals; <c>null</c> when there are fewer than two
    /// observations or one of the variables has no variation, because in those cases no correlation
    /// can be measured. A missing result is not an error.
    /// </returns>
    public static decimal? Calculate(IReadOnlyCollection<(decimal X, decimal Y)> pairs)
    {
        if (pairs.Count < 2)
        {
            return null;
        }

        var distinctX = pairs.Select(pair => pair.X).Distinct().Count();
        var distinctY = pairs.Select(pair => pair.Y).Distinct().Count();
        if (distinctX == 1 || distinctY == 1)
        {
            return null;
        }

        var xRanks = AverageRanks(pairs.Select(pair => pair.X).ToList());
        var yRanks = AverageRanks(pairs.Select(pair => pair.Y).ToList());

        // The shortcut 1 - 6·Σd²/(n(n² - 1)) only holds without ties. With average ranks the
        // coefficient is exactly the Pearson correlation of the ranks, which is Spearman's ρ
        // corrected for ties.
        var meanX = xRanks.Average();
        var meanY = yRanks.Average();

        decimal covariance = 0;
        decimal varianceX = 0;
        decimal varianceY = 0;

        for (var i = 0; i < xRanks.Length; i++)
        {
            var dx = xRanks[i] - meanX;
            var dy = yRanks[i] - meanY;
            covariance += dx * dy;
            varianceX += dx * dx;
            varianceY += dy * dy;
        }

        var coefficient = (decimal)((double)covariance / Math.Sqrt((double)(varianceX * varianceY)));

        return Math.Round(coefficient, 2);
    }

    /// <summary>Ranks a series from 1, giving equal values the average of the ranks they occupy.</summary>
    private static decimal[] AverageRanks(IReadOnlyList<decimal> values)
    {
        var ranks = new decimal[values.Count];
        var ordered = values
            .Select((value, index) => (value, index))
            .OrderBy(item => item.value)
            .ToList();

        var position = 0;
        while (position < ordered.Count)
        {
            var last = position;
            while (last + 1 < ordered.Count && ordered[last + 1].value == ordered[position].value)
            {
                last++;
            }

            // Ranks are 1-based, so a run from position to last occupies ranks position + 1 to last + 1.
            var average = (position + last + 2) / 2m;
            for (var i = position; i <= last; i++)
            {
                ranks[ordered[i].index] = average;
            }

            position = last + 1;
        }

        return ranks;
    }
}
