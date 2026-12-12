namespace Domain.Entities;

/// <summary>
/// Pedido radicado en un centro (RF-05, RF-06). La pertenencia a rutas es N:M
/// (RUTA_PEDIDO), porque un pedido puede aparecer en varias rutas (RI-02, RI-06).
/// </summary>
public class Pedido : BaseEntity
{
    public string Descripcion { get; set; } = string.Empty;
    public TipoEntrega TipoEntrega { get; set; }

    /// <summary>Low = Baja, Medium = Media, High = Urgente.</summary>
    public PriorityLevel Prioridad { get; set; }

    public decimal PesoKg { get; set; }
    public DateOnly FechaIngreso { get; set; }
    public DateTime FechaHoraLimite { get; set; }
    public EstadoPedido EstadoPedido { get; set; } = EstadoPedido.Pendiente;

    public int CoordinadorIngresoId { get; set; }
    public CoordinadorLogistico CoordinadorIngreso { get; set; } = null!;

    public int CentroPedidoId { get; set; }
    public CentroDistribucion CentroPedido { get; set; } = null!;

    public int ParadaId { get; set; }
    public Parada Parada { get; set; } = null!;
}
