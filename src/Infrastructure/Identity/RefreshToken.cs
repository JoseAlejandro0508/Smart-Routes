namespace Smart_Routes.Infrastructure.Identity;

/// <summary>
/// Refresh token issued to a user (R-13). Only the SHA-256 hash of the opaque token is stored, so a
/// leak of the table cannot be used to impersonate anyone; the row also records the expiry and the
/// revocation, which is what makes rotation and logout possible.
/// </summary>
public class RefreshToken
{
    /// <summary>Row identifier.</summary>
    public int Id { get; set; }

    /// <summary>Owner of the session.</summary>
    public required string UserId { get; set; }

    /// <summary>SHA-256 hash (hexadecimal) of the token handed to the client.</summary>
    public required string TokenHash { get; set; }

    /// <summary>Moment it stops being valid (lifetime of the refresh token).</summary>
    public DateTimeOffset ExpiresAt { get; set; }

    /// <summary>Moment it was issued; expired rows are purged from time to time.</summary>
    public DateTimeOffset CreatedAt { get; set; }

    /// <summary>Moment it was redeemed or logged out, or null while it is still valid.</summary>
    public DateTimeOffset? RevokedAt { get; set; }

    /// <summary>Navigation to the user.</summary>
    public ApplicationUser? User { get; set; }
}
