using NUnit.Framework;
using Shouldly;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Domain.Routing;

namespace Smart_Routes.Domain.UnitTests.Routing;

public class DeliveryRulesTests
{
    private static readonly DateTimeOffset Deadline = new(2026, 12, 2, 18, 0, 0, TimeSpan.Zero);

    [TestCase(DeliveryResult.Successful, 0, true)]
    [TestCase(DeliveryResult.Successful, -30, true)]
    [TestCase(DeliveryResult.Successful, 1, false)]
    [TestCase(DeliveryResult.Failed, -30, false)]
    public void OnTimeNeedsASuccessfulDeliveryBeforeTheDeadline(DeliveryResult result, int minutes, bool expected)
    {
        DeliveryRules.IsOnTime(result, Deadline.AddMinutes(minutes), Deadline).ShouldBe(expected);
    }

    [Test]
    public void EarliestDeliveryIsTheStartOfTheDayWhenTheRouteWasApprovedBefore()
    {
        var scheduled = new DateTimeOffset(2026, 12, 2, 9, 30, 0, TimeSpan.Zero);

        DeliveryRules.EarliestDelivery(scheduled, scheduled.AddDays(-1))
            .ShouldBe(new DateTimeOffset(2026, 12, 2, 0, 0, 0, TimeSpan.Zero));
    }

    [Test]
    public void EarliestDeliveryIsTheApprovalWhenItHappenedTheSameDay()
    {
        var scheduled = new DateTimeOffset(2026, 12, 2, 0, 0, 0, TimeSpan.Zero);
        var approved = scheduled.AddHours(10);

        DeliveryRules.EarliestDelivery(scheduled, approved).ShouldBe(approved);
    }
}
