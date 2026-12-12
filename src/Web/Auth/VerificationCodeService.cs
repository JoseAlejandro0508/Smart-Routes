using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Smart_Routes.Infrastructure.Data;
using Smart_Routes.Infrastructure.Identity;

namespace Smart_Routes.Web.Auth;

/// <summary>
/// Códigos de 6 dígitos de un solo uso, persistidos en la base de datos. Se usan para activar
/// la cuenta, como segundo factor del login y para restablecer la contraseña. El código en claro
/// solo existe en memoria durante la petición; en la tabla queda su hash.
/// </summary>
public sealed class VerificationCodeService(ApplicationDbContext db)
{
    /// <summary>Vida de cada código.</summary>
    public static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(10);

    /// <summary>Intentos fallidos permitidos antes de invalidar el código.</summary>
    public const int MaxAttempts = 5;

    /// <summary>Invalida los códigos anteriores del mismo motivo y emite uno nuevo.</summary>
    public async Task<string> IssueAsync(
        string userId,
        VerificationPurpose purpose,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var active = await db.VerificationCodes
            .Where(code => code.UserId == userId && code.Purpose == purpose && code.ConsumedAt == null)
            .ToListAsync(cancellationToken);

        foreach (var code in active)
        {
            code.ConsumedAt = now;
        }

        var plainCode = RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6");
        db.VerificationCodes.Add(new VerificationCode
        {
            UserId = userId,
            Purpose = purpose,
            CodeHash = Hash(plainCode),
            CreatedAt = now,
            ExpiresAt = now.Add(Lifetime)
        });

        await db.SaveChangesAsync(cancellationToken);
        return plainCode;
    }

    /// <summary>Canjea el código una sola vez. Devuelve <c>false</c> si no existe, expiró o no coincide.</summary>
    public async Task<bool> TryRedeemAsync(
        string userId,
        VerificationPurpose purpose,
        string code,
        CancellationToken cancellationToken = default)
    {
        var entry = await db.VerificationCodes
            .Where(candidate => candidate.UserId == userId
                && candidate.Purpose == purpose
                && candidate.ConsumedAt == null)
            .OrderByDescending(candidate => candidate.CreatedAt)
            .FirstOrDefaultAsync(cancellationToken);

        if (entry is null)
        {
            return false;
        }

        var now = DateTimeOffset.UtcNow;
        if (entry.ExpiresAt <= now)
        {
            entry.ConsumedAt = now;
            await db.SaveChangesAsync(cancellationToken);
            return false;
        }

        if (!CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(entry.CodeHash),
                Encoding.UTF8.GetBytes(Hash(code.Trim()))))
        {
            entry.Attempts++;
            if (entry.Attempts >= MaxAttempts)
            {
                entry.ConsumedAt = now;
            }

            await db.SaveChangesAsync(cancellationToken);
            return false;
        }

        // Un código canjeado no vuelve a servir.
        entry.ConsumedAt = now;
        await db.SaveChangesAsync(cancellationToken);
        return true;
    }

    private static string Hash(string code) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(code)));
}
