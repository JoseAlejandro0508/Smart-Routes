using Smart_Routes.Domain.Enums;
namespace Smart_Routes.Domain.Entities;

/// <summary>
/// Solicitud virtual de reprogramación de entrega realizada por un
/// repartidor, especificando el coordinador que la ejecutará.
/// </summary>

public class SolicitudReprogramacion
{

    public required string Id { get; set; }

    public required string RepartidorSolicitanteId { get; set; }

    public required string CoordinadorEjecutorId { get; set; }

    public required string PedidoId { get; set; }

    public required string RutaOriginalId { get; set; }

    public required string? RutaNuevaId { get; set; }

    public EstadoReprogramacion Estado { get; set; }

    public required string Motivo { get; set; }

    public DateTime FechaSolicitud { get; set; }

    public DateTime? FechaResultado { get; set; }

    public required string? ResultadoManual { get; set; }
}