using Smart_Routes.Domain.Enums;

namespace Smart_Routes.Domain.Entities;

/// <summary>Administrador del sistema: evita duplicados y doble asignación.</summary>

public class AdministradorSistema
{

    public required string Id { get; set; }

    public required string Nombre { get; set; }

    public required string Email { get; set; }
}