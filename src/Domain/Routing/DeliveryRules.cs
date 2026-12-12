namespace Smart_Routes.Domain.Routing;

/// <summary>Rules about delivery records that need data from several entities (3.2 and 3.3).</summary>
public static class DeliveryRules
{
    /// <summary>
    /// A delivery is on time if it was successful and not later than the order's deadline.
    /// It is never stored: every query computes it.
    /// </summary>
    public static bool IsOnTime(DeliveryResult result, DateTimeOffset deliveredAt, DateTimeOffset deadlineAt) =>
        result == DeliveryResult.Successful && deliveredAt <= deadlineAt;

    /// <summary>Same rule for an order of a route; without a delivery record it is not on time.</summary>
    public static bool IsOnTime(DeliveryRecord? record, DateTimeOffset deadlineAt) =>
        record is not null && IsOnTime(record.Result, record.DeliveredAt, deadlineAt);

    /// <summary>
    /// Earliest moment a delivery of the route can have: the start of its scheduled day
    /// or the review that approved it, whichever is later.
    /// </summary>
    public static DateTimeOffset EarliestDelivery(DateTimeOffset scheduledDate, DateTimeOffset approvedAt)
    {
        var dayStart = new DateTimeOffset(scheduledDate.Date, scheduledDate.Offset);
        return dayStart > approvedAt ? dayStart : approvedAt;
    }
}
