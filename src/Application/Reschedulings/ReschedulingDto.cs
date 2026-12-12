using Smart_Routes.Domain.Entities;
using Smart_Routes.Domain.Enums;

namespace Smart_Routes.Application.Reschedulings;

/// <summary>A rescheduling request and its resolution.</summary>
/// <param name="Id">Request identifier.</param>
/// <param name="RouteId">Route of the order.</param>
/// <param name="OrderId">Order to reschedule.</param>
/// <param name="OrderDescription">Order description.</param>
/// <param name="Reason">Reason given by the delivery person.</param>
/// <param name="RequestDate">Date of the request.</param>
/// <param name="Status">Pending or Resolved.</param>
/// <param name="ManualResult">Result chosen by the coordinator; null until it is resolved.</param>
/// <param name="ResolutionDate">Date of the resolution; null until it is resolved.</param>
/// <param name="ResolverCoordinatorId">Coordinator in charge of the request.</param>
/// <param name="ResolverCoordinatorName">Name of that coordinator.</param>
public sealed record ReschedulingDto(
    int Id,
    int RouteId,
    int OrderId,
    string OrderDescription,
    string Reason,
    DateTimeOffset RequestDate,
    ReschedulingStatus Status,
    ManualResolution? ManualResult,
    DateTimeOffset? ResolutionDate,
    string ResolverCoordinatorId,
    string ResolverCoordinatorName)
{
    /// <summary>Builds the DTO from a request and its order.</summary>
    public static ReschedulingDto From(Rescheduling rescheduling, Order order, IReadOnlyDictionary<string, string> coordinatorNames) => new(
        rescheduling.Id,
        rescheduling.RouteId,
        rescheduling.OrderId,
        order.Description,
        rescheduling.Reason,
        rescheduling.RequestDate,
        rescheduling.Status,
        rescheduling.ManualResult,
        rescheduling.ResolutionDate,
        rescheduling.ResolverCoordinatorId,
        coordinatorNames.GetValueOrDefault(rescheduling.ResolverCoordinatorId, rescheduling.ResolverCoordinatorId));
}
