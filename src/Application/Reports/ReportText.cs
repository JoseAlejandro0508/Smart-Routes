using System.Globalization;
using Smart_Routes.Domain.Enums;
using RouteStatus = Smart_Routes.Domain.Enums.RouteStatus;

namespace Smart_Routes.Application.Reports;

/// <summary>Texts of the report cells, as the user reads them.</summary>
internal static class ReportText
{
    /// <summary>Date in UTC. Year first, so sorting the text also sorts the dates.</summary>
    public static string Of(DateTimeOffset date) => date.UtcDateTime.ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture);

    public static string Of(RouteStatus status) => status switch
    {
        RouteStatus.PendingApproval => "Pendiente de aprobación",
        RouteStatus.Approved => "Aprobada",
        RouteStatus.Rejected => "Rechazada",
        RouteStatus.InModification => "En modificación",
        _ => status.ToString()
    };

    public static string Of(ReviewDecision decision) => decision switch
    {
        ReviewDecision.Approved => "Aprobada",
        ReviewDecision.Rejected => "Rechazada",
        _ => "Pendiente"
    };

    public static string Of(OrderPriority priority) => priority switch
    {
        OrderPriority.Low => "Baja",
        OrderPriority.Medium => "Media",
        OrderPriority.Urgent => "Urgente",
        _ => priority.ToString()
    };

    public static string Of(BalanceMetric metric, DeliveryType? targetType) => metric switch
    {
        BalanceMetric.OrderCount => "Cantidad de pedidos",
        BalanceMetric.DeliveryTypeProportion => $"Proporción de {Of(targetType)}",
        BalanceMetric.ZoneCount => "Cantidad de zonas",
        BalanceMetric.TotalWeight => "Peso total (kg)",
        BalanceMetric.StopCount => "Cantidad de paradas",
        _ => metric.ToString()
    };

    public static string Of(ComparisonOperator comparison) => comparison switch
    {
        ComparisonOperator.LessThanOrEqual => "≤",
        ComparisonOperator.GreaterThanOrEqual => "≥",
        ComparisonOperator.Equal => "=",
        _ => comparison.ToString()
    };

    private static string Of(DeliveryType? type) => type switch
    {
        DeliveryType.Parcel => "paquetería",
        DeliveryType.Documents => "documentos",
        DeliveryType.Perishable => "perecederos",
        _ => "tipo de entrega"
    };
}
