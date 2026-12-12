namespace Smart_Routes.Web.Auth;

/// <summary>
/// Refresh token cookie (R-13): <c>httpOnly</c> so JavaScript cannot read it (an XSS cannot steal
/// the session), scoped to the auth endpoints so it is not sent with every request, and
/// <c>SameSite=Lax</c> against cross-site requests.
/// </summary>
public static class RefreshCookie
{
    /// <summary>Name of the cookie.</summary>
    public const string Name = "refreshToken";

    /// <summary>Only the auth endpoints receive it.</summary>
    public const string Path = "/api/auth";

    /// <summary>Writes the cookie with the lifetime of the refresh token.</summary>
    public static void Append(HttpContext context, string token, JwtOptions options) =>
        context.Response.Cookies.Append(Name, token, Options(context, DateTimeOffset.UtcNow.AddDays(options.RefreshTokenDays)));

    /// <summary>Reads the token sent by the browser, or null when there is no cookie.</summary>
    public static string? Read(HttpContext context) =>
        context.Request.Cookies.TryGetValue(Name, out var token) ? token : null;

    /// <summary>Removes the cookie (logout, password change).</summary>
    public static void Clear(HttpContext context) =>
        context.Response.Cookies.Delete(Name, Options(context, expires: null));

    private static CookieOptions Options(HttpContext context, DateTimeOffset? expires) => new()
    {
        HttpOnly = true,
        // HTTP in development, HTTPS in production: the flag follows the request.
        Secure = context.Request.IsHttps,
        SameSite = SameSiteMode.Lax,
        Path = Path,
        Expires = expires,
        IsEssential = true
    };
}
