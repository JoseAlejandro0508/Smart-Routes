namespace Domain.Entities;

/// <summary>Repartidor (RF-03). La flota es un atributo, no una entidad.</summary>
public class Repartidor : BaseEntity
{
    public string Nombre { get; set; } = string.Empty;
    public int Edad { get; set; }
    public string Flota { get; set; } = string.Empty;
}
