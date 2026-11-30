using Smart_Routes.Domain.Enums;
namespace Smart_Routes.Domain.Entities;

/// <summary>
/// Zona de Smart_Routes. Puede modelarse embebida dentro del centro o como
/// documento referenciado si se comparte entre centros.
/// </summary>

public class Zona
{

public required string Id { get; set; }

public required string Nombre { get; set; }

public required string CodigoPostal { get; set; }

public required string CentroDistribucionId { get; set; }   // Referencia al centro dueño

public double Latitud { get; set; }

public double Longitud { get; set; }
}