namespace Smart_Routes.Application.Reports;

/// <summary>
/// Kendall's rank correlation coefficient τb, reported next to Spearman's ρ by the priority and
/// performance report (RI-06). It measures how often two observations are in the same order in both
/// variables and, unlike τa, it corrects for the ties that appear when a variable only has a few
/// levels, as happens with the order priority.
/// </summary>
public static class KendallCorrelation
{
    /// <summary>
    /// Calculates τb over a set of observations. Concordant pairs count +1, discordant pairs −1 and
    /// pairs tied in either variable are left out of the numerator but not of the denominator, which
    /// is corrected by the number of tied pairs of each variable.
    /// </summary>
    /// <param name="pairs">Observations; each one has the two values to correlate.</param>
    /// <returns>
    /// The coefficient rounded to two decimals; <c>null</c> when there are fewer than two
    /// observations or one of the variables has no variation, because the denominator is zero and no
    /// correlation can be measured. A missing result is not an error.
    /// </returns>
    public static decimal? Calculate(IReadOnlyCollection<(decimal X, decimal Y)> pairs)
    {
        if (pairs.Count < 2)
        {
            return null;
        }

        var values = pairs.ToList();
        var n = values.Count;

        long concordant = 0;
        long discordant = 0;

        for (var i = 0; i < n; i++)
        {
            for (var j = i + 1; j < n; j++)
            {
                var dx = values[j].X - values[i].X;
                var dy = values[j].Y - values[i].Y;

                // A pair tied in either variable does not add to the numerator.
                if (dx == 0 || dy == 0)
                {
                    continue;
                }

                if (dx * dy > 0)
                {
                    concordant++;
                }
                else
                {
                    discordant++;
                }
            }
        }

        var pairCount = (long)n * (n - 1) / 2;
        var tiesX = TiePairs(values.Select(value => value.X));
        var tiesY = TiePairs(values.Select(value => value.Y));

        var denominator = Math.Sqrt((double)(pairCount - tiesX) * (pairCount - tiesY));
        if (denominator == 0)
        {
            return null;
        }

        return Math.Round((decimal)((concordant - discordant) / denominator), 2);
    }

    /// <summary>Number of pairs tied in a variable: for each group of equal values, t·(t − 1)/2.</summary>
    private static long TiePairs(IEnumerable<decimal> values) =>
        values.GroupBy(value => value).Sum(group => (long)group.Count() * (group.Count() - 1) / 2);
}
