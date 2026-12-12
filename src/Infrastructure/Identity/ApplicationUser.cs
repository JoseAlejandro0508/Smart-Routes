using Microsoft.AspNetCore.Identity;
using Smart_Routes.Domain.Enums;

namespace Smart_Routes.Infrastructure.Identity;

/// <summary>
/// USUARIO (superentity of the ISA hierarchy). Identity provides id_usuario (Id), email
/// and password_hash (PasswordHash); the report's remaining attributes are added here.
/// </summary>
public class ApplicationUser : IdentityUser
{

    public string? FirstName { get; set; }
    public string? LastName { get; set;}


    /// <summary>activo: users are never deleted, only deactivated (RF-01).</summary>
    public bool Active { get; set; } = true;

    /// <summary>
    /// Pide un código SMS después de la contraseña (segundo factor por teléfono). Se activa al
    /// verificar el teléfono en el registro; los usuarios demo lo mantienen apagado.
    /// </summary>
    public bool SmsTwoFactorEnabled { get; set; }

    /// <summary>
    /// Último inicio de sesión completado. Mientras sea nulo la cuenta nunca se ha usado, así que
    /// el login pide un código de verificación aunque el segundo factor esté apagado.
    /// </summary>
    public DateTimeOffset? LastLoginAt { get; set; }


}
