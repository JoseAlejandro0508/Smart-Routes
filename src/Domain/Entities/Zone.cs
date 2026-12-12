namespace Domain.Entities;

/// <summary>Zona atendida por uno o más centros. Las vías entre zonas viven en el grafo externo.</summary>
public class Zona : BaseEntity
{
    public string Nombre { get; set; } = string.Empty;
}
