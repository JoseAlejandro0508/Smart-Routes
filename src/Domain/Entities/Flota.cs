using Smart_Routes.Domain.Enums;

namespace Smart_Routes.Domain.Entities;

/// <summary>Flota a la que pertenece un repartidor.</summary>
public class Flota
{

    public required string Id { get; set; }

    public required string Nombre { get; set; }

    public required string TipoVehiculo { get; set; }

    public int CapacidadMaxima { get; set; }

    public double PesoMaximoKg { get; set; }
}
