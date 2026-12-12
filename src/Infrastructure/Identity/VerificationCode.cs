namespace Smart_Routes.Infrastructure.Identity;

/// <summary>Motivo del código de un solo uso.</summary>
public enum VerificationPurpose
{
    /// <summary>Activar la cuenta recién registrada.</summary>
    Registration = 0,

    /// <summary>Segundo factor del inicio de sesión.</summary>
    Login = 1,

    /// <summary>Restablecer la contraseña.</summary>
    PasswordReset = 2
}

/// <summary>
/// Código de 6 dígitos de un solo uso, persistido para que sobreviva a un reinicio del servidor.
/// Solo se guarda el hash; al canjearlo se marca <see cref="ConsumedAt"/> y no vuelve a servir.
/// </summary>
public class VerificationCode
{
    /// <summary>Row identifier.</summary>
    public int Id { get; set; }

    /// <summary>Owner of the code.</summary>
    public required string UserId { get; set; }

    /// <summary>What the code is for.</summary>
    public VerificationPurpose Purpose { get; set; }

    /// <summary>SHA-256 hash (hexadecimal) of the 6-digit code.</summary>
    public required string CodeHash { get; set; }

    /// <summary>Moment it was issued.</summary>
    public DateTimeOffset CreatedAt { get; set; }

    /// <summary>Moment it stops being valid.</summary>
    public DateTimeOffset ExpiresAt { get; set; }

    /// <summary>Moment it was redeemed or invalidated, or null while it is still usable.</summary>
    public DateTimeOffset? ConsumedAt { get; set; }

    /// <summary>Failed attempts so far; the code is invalidated after five.</summary>
    public int Attempts { get; set; }

    /// <summary>Navigation to the user.</summary>
    public ApplicationUser? User { get; set; }
}
