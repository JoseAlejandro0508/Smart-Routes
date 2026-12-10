using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Smart_Routes.Infrastructure.Data;
using Smart_Routes.Infrastructure.Identity;

namespace Smart_Routes.Web.Auth;

/// <summary>
/// Persistent store of refresh tokens (R-13). Unlike the old in-memory dictionary, sessions survive
/// a restart of the API and work with more than one instance, because the tokens live in SQL Server.
/// </summary>
/// <remarks>
/// Only the SHA-256 hash of each opaque token is stored. Every redemption revokes the row (rotation),
/// and redeeming an already revoked token is treated as a stolen token: all the sessions of that
/// user are revoked. Revocation on logout and on password change is immediate.
/// </remarks>
public sealed class RefreshTokenStore
{
    private readonly ApplicationDbContext _context;
    private readonly TimeProvider _timeProvider;

    /// <summary>Creates the store over the database unit of work.</summary>
    public RefreshTokenStore(ApplicationDbContext context, TimeProvider timeProvider)
    {
        _context = context;
        _timeProvider = timeProvider;
    }

    /// <summary>Issues a token for the user, purging their expired rows first.</summary>
    public async Task<string> CreateAsync(string userId, TimeSpan lifetime, CancellationToken cancellationToken = default)
    {
        var now = _timeProvider.GetUtcNow();

        // Expired tokens are useless: deleting them here keeps the table small without a background job.
        await _context.RefreshTokens
            .Where(token => token.UserId == userId && token.ExpiresAt <= now)
            .ExecuteDeleteAsync(cancellationToken);

        var token = Convert.ToBase64String(RandomNumberGenerator.GetBytes(64));
        _context.RefreshTokens.Add(new RefreshToken
        {
            UserId = userId,
            TokenHash = Hash(token),
            ExpiresAt = now.Add(lifetime),
            CreatedAt = now
        });
        await _context.SaveChangesAsync(cancellationToken);

        return token;
    }

    /// <summary>
    /// Redeems a token once (rotation) and returns the user it belongs to, or null when it is
    /// unknown, expired or revoked. A revoked token means it was already used: every session of
    /// that user is revoked as a precaution against a stolen token.
    /// </summary>
    public async Task<string?> RedeemAsync(string token, CancellationToken cancellationToken = default)
    {
        var hash = Hash(token);
        var entry = await _context.RefreshTokens
            .FirstOrDefaultAsync(stored => stored.TokenHash == hash, cancellationToken);

        if (entry is null)
        {
            return null;
        }

        var now = _timeProvider.GetUtcNow();

        if (entry.RevokedAt is not null)
        {
            // The token was already rotated or logged out: somebody is replaying it.
            await RevokeAllAsync(entry.UserId, cancellationToken);
            return null;
        }

        if (entry.ExpiresAt <= now)
        {
            return null;
        }

        entry.RevokedAt = now;
        await _context.SaveChangesAsync(cancellationToken);

        return entry.UserId;
    }

    /// <summary>Revokes one token (logout of that session).</summary>
    public async Task RevokeAsync(string token, CancellationToken cancellationToken = default)
    {
        var now = _timeProvider.GetUtcNow();
        await _context.RefreshTokens
            .Where(stored => stored.TokenHash == Hash(token) && stored.RevokedAt == null)
            .ExecuteUpdateAsync(setters => setters.SetProperty(stored => stored.RevokedAt, now), cancellationToken);
    }

    /// <summary>Revokes every token of the user (logout everywhere, password change).</summary>
    public async Task RevokeAllAsync(string userId, CancellationToken cancellationToken = default)
    {
        var now = _timeProvider.GetUtcNow();
        await _context.RefreshTokens
            .Where(stored => stored.UserId == userId && stored.RevokedAt == null)
            .ExecuteUpdateAsync(setters => setters.SetProperty(stored => stored.RevokedAt, now), cancellationToken);
    }

    /// <summary>Hash stored in the table: the raw token never reaches the database.</summary>
    private static string Hash(string token) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
}
