using Domain.Enums;

namespace Domain.Entities;

/// <summary>
/// Coordinador logístico. Puede crear/validar rutas en los centros
/// para los que está autorizado.
/// </summary>
public class CoordinadorLogistico
{

    public required string Id { get; set; }

    public required string Nombre { get; set; }

    public required string Especialidad { get; set; }

    // Centros para los que está autorizado (referencias)

    public List<string> CentrosAutorizadosIds { get; set; } = new();

    public DateTime FechaIngreso { get; set; }

}