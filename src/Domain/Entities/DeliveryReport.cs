using Smart_Routes.Domain.Enums;

namespace Smart_Routes.Domain.Entities;

/// <summary>
/// Registro de una entrega ejecutada dentro de una ruta. Garantiza el
/// almacenamiento de cada entrega registrada.
/// </summary>

public class ReporteEntrega
{

    public required string Id { get; set; }

    public required string RutaId { get; set; }

    public required string ParadaId { get; set; }

    public required string PedidoId { get; set; }

    public required string RepartidorId { get; set; }

    public required string CentroDistribucionId { get; set; }

    public TipoEntrega PrioridadPedido { get; set; }

    public DateTime FechaHoraEntrega { get; set; }

    public bool EntregadoATiempo { get; set; }

    public required string? Observaciones { get; set; }

}