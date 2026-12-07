using Domain.Enums;

namespace Domain.Entities;

/// <summary>Administrador del sistema: evita duplicados y doble asignación.</summary>

public class AdministradorSistema
{

    public required string Id { get; set; }

    public required string Nombre { get; set; }

    public required string Email { get; set; }
}