namespace Domain.Entities;

/// <summary>Supervisor de operaciones (RF-04): revisa y aprueba rutas.</summary>
public class SupervisorOperaciones : BaseEntity
{
    public string Nombre { get; set; } = string.Empty;
    public string AreaControl { get; set; } = string.Empty;
}
