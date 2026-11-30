using Smart_Routes.Domain.Enums;
namespace Smart_Routes.Domain.Entities;

/// <summary>
/// Pedido ingresado por un coordinador. Clasificado por zona, tipo de
/// entrega y prioridad. Puede formar parte de una ruta.
/// </summary>

public class Pedido
{

    public required string Id { get; set; }

    public required string CentroDistribucionId { get; set; }

    public required string ZonaId { get; set; }                  // Referencia a zona

    public required string CoordinadorCreadorId { get; set; }    // Quién lo ingresó

    public TipoEntrega TipoEntrega { get; set; }

    public NivelPrioridad Prioridad { get; set; }

    public required string Descripcion { get; set; }

    public required string DireccionEntrega { get; set; }

    public double PesoKg { get; set; }

    public DateTime FechaCreacion { get; set; }

    public bool Duplicado { get; set; }                 // Control del admin

    public required string? RutaId { get; set; }                 // Ruta a la que pertenece (null si libre)
}