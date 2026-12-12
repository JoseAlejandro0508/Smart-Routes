namespace Domain.Entities;

/// <summary>
/// Ruta generada automáticamente (RF-07). El estado NO se almacena: se deriva
/// de la última revisión y de la existencia de parámetros indicados (RF-12).
/// </summary>
public class Ruta : BaseEntity
{
    public DateTime FechaCreacion { get; set; }
    public DateTime FechaProgramada { get; set; }
    public decimal CapacidadVehiculoKg { get; set; }

    public int CoordinadorGeneradorId { get; set; }
    public CoordinadorLogistico CoordinadorGenerador { get; set; } = null!;

    public int CentroRutaId { get; set; }
    public CentroDistribucion CentroRuta { get; set; } = null!;

    /// <summary>Se completa al asignar la ruta aprobada.</summary>
    public int? RepartidorId { get; set; }
    public Repartidor? Repartidor { get; set; }

    /// <summary>Ruta reconfeccionada desde una revisión rechazada; único cuando no es nulo.</summary>
    public int? RevisionOrigenId { get; set; }
    public Revision? RevisionOrigen { get; set; }

    public ICollection<Revision> Revisiones { get; set; } = new List<Revision>();
    public ICollection<RutaParametro> ParametrosAplicados { get; set; } = new List<RutaParametro>();
    public ICollection<RutaPedido> Pedidos { get; set; } = new List<RutaPedido>();
    public ICollection<RutaParada> Paradas { get; set; } = new List<RutaParada>();
}
