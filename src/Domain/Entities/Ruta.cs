using Smart_Routes.Domain.Enums;

namespace Smart_Routes.Domain.Entities;

///<summary>
/// Ruta de Smart_Routes generada automáticamente. Almacena los parámetros
/// (criterios de equilibrio) utilizados en su generación y las paradas
/// que la componen (embebidas).
/// </summary>

public class Ruta
{

    public required string Id { get; set; }

    public required string CentroDistribucionId { get; set; }

    public required string CoordinadorCreadorId { get; set; }    // Quién la generó

    public required string? SupervisorValidadorId { get; set; }  // Quién la aprobó

    public EstadoRuta Estado { get; set; }

    public DateTime FechaCreacion { get; set; }

    public DateTime? FechaValidacion { get; set; }

    public string? ObservacionesValidacion { get; set; }

    // Parámetros/criterios de equilibrio utilizados (embebidos junto a la ruta)

    public List<ParametroCriterio> ParametrosUtilizados { get; set; } = new();

    // Paradas que componen la ruta (embebidas)

    public List<Parada> Paradas { get; set; } = new();

    // Repartidor asignado (referencia; control de doble asignación en servicio)

    public required string? RepartidorAsignadoId { get; set; }

    public DateTime? FechaAsignacion { get; set; }
}
