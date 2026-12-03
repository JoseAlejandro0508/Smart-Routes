using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;
using Smart_Routes.Domain.Routing;

namespace Smart_Routes.Application.Deliveries;

/// <summary>An order of an assigned route, with the result of its delivery if there is one.</summary>
/// <param name="OrderId">Order identifier.</param>
/// <param name="Description">Order description.</param>
/// <param name="Address">Address of the stop.</param>
/// <param name="ZoneName">Zone of the stop.</param>
/// <param name="Priority">Order priority.</param>
/// <param name="DeadlineAt">Delivery deadline of the order.</param>
/// <param name="Result">Pending, Successful or Failed.</param>
/// <param name="Observations">Observations of the delivery.</param>
/// <param name="DeliveredAt">Date of the attempt; null while it is pending.</param>
/// <param name="OnTime">Whether it was delivered on time; null while it is pending.</param>
public sealed record AssignedStopDto(
    int OrderId,
    string Description,
    string Address,
    string ZoneName,
    OrderPriority Priority,
    DateTimeOffset DeadlineAt,
    string Result,
    string? Observations,
    DateTimeOffset? DeliveredAt,
    bool? OnTime)
{
    /// <summary>Builds the DTO. The order must be loaded with its stop and zone.</summary>
    public static AssignedStopDto From(Order order, DeliveryRecord? record) => new(
        order.Id,
        order.Description,
        order.Stop.Address,
        order.Stop.Zone.Name,
        order.Priority,
        order.DeadlineAt,
        record is null ? "Pending" : record.Result.ToString(),
        record?.Observations,
        record?.DeliveredAt,
        record is null ? null : DeliveryRules.IsOnTime(record.Result, record.DeliveredAt, order.DeadlineAt));
}
