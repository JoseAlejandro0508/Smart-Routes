namespace Domain.Entities;

/// <summary>Centro de distribución (RF-01). Entidad raíz del modelo relacional.</summary>
public class CentroDistribucion : BaseEntity
{
    public string Nombre { get; set; } = string.Empty;
    public string ProgramaLogistico { get; set; } = string.Empty;
}
