namespace Domain.Entities;

/// <summary>Punto físico de entrega (RF-05). Su zona se deriva de LOCALIZADA_EN.</summary>
public class Parada : BaseEntity
{
    public string Direccion { get; set; } = string.Empty;

    public int ZonaId { get; set; }
    public Zona Zona { get; set; } = null!;
}
