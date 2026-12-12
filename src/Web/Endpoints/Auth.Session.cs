using System.Security.Claims;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using Smart_Routes.Infrastructure.Identity;
using Smart_Routes.Web.Auth;

namespace Smart_Routes.Web.Endpoints;

/// <summary>Manejo de la sesión: refresco de tokens, usuario actual y cierre de sesión.</summary>
public partial class Auth
{
    /// <summary>Canjea un token de refresco (cuerpo o cookie httpOnly) y rota ambos tokens.</summary>
    public static async Task<IResult> Refresh(
        HttpContext httpContext,
        UserManager<ApplicationUser> users,
        RefreshTokenStore refreshTokens,
        TokenService tokens,
        RefreshRequest? request)
    {
        // The browser sends the httpOnly cookie; non-browser clients can still send the body.
        var token = request?.RefreshToken ?? RefreshCookie.Read(httpContext);
        if (string.IsNullOrWhiteSpace(token))
        {
            return TypedResults.Unauthorized();
        }

        var userId = await refreshTokens.RedeemAsync(token);
        if (userId is null)
        {
            RefreshCookie.Clear(httpContext);
            return TypedResults.Unauthorized();
        }

        var user = await users.FindByIdAsync(userId);
        if (user is null || !user.Active)
        {
            return TypedResults.Unauthorized();
        }

        return TypedResults.Ok(await IssueTokens(httpContext, users, tokens, user));
    }

    /// <summary>Devuelve el usuario autenticado y su rol principal.</summary>
    public static async Task<IResult> Me(
        HttpContext httpContext,
        UserManager<ApplicationUser> users)
    {
        var userId = httpContext.User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (userId is null)
        {
            return TypedResults.Unauthorized();
        }

        var user = await users.FindByIdAsync(userId);
        if (user is null || !user.Active)
        {
            return TypedResults.Unauthorized();
        }

        var roles = await users.GetRolesAsync(user);
        return TypedResults.Ok(new UserResponse(
            user.Id,
            TokenService.DisplayName(user),
            user.Email ?? string.Empty,
            roles.FirstOrDefault() ?? string.Empty));
    }

    /// <summary>Revoca el token de refresco indicado (cuerpo o cookie), o todos los del usuario.</summary>
    public static async Task<IResult> Logout(
        HttpContext httpContext,
        RefreshTokenStore refreshTokens,
        LogoutRequest? request)
    {
        var token = request?.RefreshToken ?? RefreshCookie.Read(httpContext);
        if (!string.IsNullOrWhiteSpace(token))
        {
            await refreshTokens.RevokeAsync(token);
        }
        else
        {
            var userId = httpContext.User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (userId is not null)
            {
                await refreshTokens.RevokeAllAsync(userId);
            }
        }

        RefreshCookie.Clear(httpContext);
        return TypedResults.NoContent();
    }

    /// <summary>
    /// Marca el inicio de sesión como completado. A partir de ahí la cuenta deja de pedir el
    /// código de "primer uso" (el segundo factor configurado sigue aplicándose).
    /// </summary>
    private static async Task MarkLoginAsync(UserManager<ApplicationUser> users, ApplicationUser user)
    {
        user.LastLoginAt = DateTimeOffset.UtcNow;

        // La marca es informativa: si no se pudiera guardar, el inicio de sesión no se bloquea.
        await users.UpdateAsync(user);
    }

    private static async Task<object> IssueTokens(
        HttpContext httpContext,
        UserManager<ApplicationUser> users,
        TokenService tokens,
        ApplicationUser user)
    {
        var roles = await users.GetRolesAsync(user);
        var pair = await tokens.CreateTokensAsync(user, roles);

        // The refresh token also travels in an httpOnly cookie (R-13); the body keeps it for
        // clients that cannot use cookies (the current frontend can switch to the cookie).
        var jwt = httpContext.RequestServices.GetRequiredService<IOptions<JwtOptions>>().Value;
        RefreshCookie.Append(httpContext, pair.RefreshToken, jwt);

        return new
        {
            accessToken = pair.AccessToken,
            refreshToken = pair.RefreshToken,
            expiresIn = pair.ExpiresIn,
            tokenType = "Bearer"
        };
    }
}
