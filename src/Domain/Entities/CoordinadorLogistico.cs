namespace Domain.Entities;

/// <summary>Coordinador logístico (RF-02): ingresa pedidos, define criterios y genera rutas.</summary>
public class CoordinadorLogistico : BaseEntity
{
    public string Nombre { get; set; } = string.Empty;
    public string Especialidad { get; set; } = string.Empty;
}
