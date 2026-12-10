using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Options;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Infrastructure.Identity;
using Smart_Routes.Web.Auth;

namespace Smart_Routes.Web.Endpoints;

/// <summary>
/// Inicio de sesión con proveedores externos (Google, Facebook, Apple).
/// El flujo es el estándar de código de autorización: el backend redirige al
/// proveedor, recibe el callback, canjea el código, localiza/crea el usuario y
/// vuelve al frontend con los tokens JWT en la URL de retorno.
/// </summary>
public class ExternalAuth : IEndpointGroup
{
    public static string RoutePrefix => "/api/auth/external";

    public static void Map(RouteGroupBuilder groupBuilder)
    {
        groupBuilder.MapGet(Providers, "providers");
        groupBuilder.MapGet(Start, "{provider}/start");
        groupBuilder.MapGet(CallbackGet, "{provider}/callback").WithName("CallbackGet");
        // Apple responde con response_mode=form_post: el callback llega por POST.
        groupBuilder.MapPost(CallbackPost, "{provider}/callback").WithName("CallbackPost");
    }

    /// <summary>Qué proveedores tienen credenciales configuradas en el backend.</summary>
    public static IResult Providers(IOptions<OAuthOptions> options) =>
        TypedResults.Ok(options.Value.Availability());

    /// <summary>Redirige al proveedor con un estado de un solo uso.</summary>
    public static IResult Start(
        string provider,
        string? returnUrl,
        HttpRequest request,
        IOptions<OAuthOptions> options,
        OAuthStateStore states)
    {
        var settings = options.Value.For(provider);
        if (settings is null || !settings.IsConfigured)
        {
            return TypedResults.NotFound(new { error = "provider_not_configured" });
        }

        var destination = SafeReturnUrl(returnUrl, options.Value.FrontendCallbackUrl);
        var state = states.Create(provider, destination);
        var callback = CallbackUri(request, provider);

        var query = new Dictionary<string, string?>
        {
            ["client_id"] = settings.ClientId,
            ["redirect_uri"] = callback,
            ["response_type"] = "code",
            ["scope"] = settings.Scopes,
            ["state"] = state
        };

        if (settings.ResponseModeFormPost)
        {
            query["response_mode"] = "form_post";
        }

        return TypedResults.Redirect(QueryHelpers.AddQueryString(settings.AuthorizationEndpoint, query));
    }

    /// <summary>Recibe el código del proveedor (GET), emite tokens y vuelve al frontend.</summary>
    public static async Task<IResult> CallbackGet(
        string provider,
        HttpRequest request,
        IOptions<OAuthOptions> options,
        IOptions<JwtOptions> jwt,
        OAuthStateStore states,
        UserManager<ApplicationUser> users,
        TokenService tokens,
        IHttpClientFactory httpClientFactory,
        ILogger<ExternalAuth> logger) =>
        await CallbackInternal(provider, request, options, jwt, states, users, tokens, httpClientFactory, logger);

    /// <summary>Recibe el código del proveedor (POST / form_post de Apple), emite tokens y vuelve al frontend.</summary>
    public static async Task<IResult> CallbackPost(
        string provider,
        HttpRequest request,
        IOptions<OAuthOptions> options,
        IOptions<JwtOptions> jwt,
        OAuthStateStore states,
        UserManager<ApplicationUser> users,
        TokenService tokens,
        IHttpClientFactory httpClientFactory,
        ILogger<ExternalAuth> logger) =>
        await CallbackInternal(provider, request, options, jwt, states, users, tokens, httpClientFactory, logger);

    private static async Task<IResult> CallbackInternal(
        string provider,
        HttpRequest request,
        IOptions<OAuthOptions> options,
        IOptions<JwtOptions> jwt,
        OAuthStateStore states,
        UserManager<ApplicationUser> users,
        TokenService tokens,
        IHttpClientFactory httpClientFactory,
        ILogger<ExternalAuth> logger)
    {
        var settings = options.Value.For(provider);
        if (settings is null || !settings.IsConfigured)
        {
            return TypedResults.NotFound(new { error = "provider_not_configured" });
        }

        var (code, state, appleUserJson) = await ReadCallbackAsync(request);
        if (!string.IsNullOrWhiteSpace(request.Query["error"]))
        {
            return RedirectWithError(options.Value.FrontendCallbackUrl, request.Query["error"].ToString());
        }

        if (string.IsNullOrWhiteSpace(code) || string.IsNullOrWhiteSpace(state) ||
            !states.TryRedeem(state, provider, out var returnUrl))
        {
            return RedirectWithError(options.Value.FrontendCallbackUrl, "invalid_state");
        }

        try
        {
            var payload = await ExchangeCodeAsync(httpClientFactory, settings, code, CallbackUri(request, provider));
            var profile = await ReadProfileAsync(httpClientFactory, settings, payload, appleUserJson);

            if (string.IsNullOrWhiteSpace(profile.Email))
            {
                return RedirectWithError(returnUrl, "email_unavailable");
            }

            var user = await users.FindByEmailAsync(profile.Email);
            if (user is null)
            {
                user = new ApplicationUser
                {
                    UserName = profile.Email,
                    Email = profile.Email,
                    EmailConfirmed = true,
                    FirstName = profile.FirstName,
                    LastName = profile.LastName
                };

                var created = await users.CreateAsync(user, RandomPassword());
                if (!created.Succeeded)
                {
                    logger.LogWarning(
                        "No se pudo crear la cuenta OAuth {Email}: {Errors}",
                        profile.Email,
                        string.Join(" ", created.Errors.Select(error => error.Description)));
                    return RedirectWithError(returnUrl, "account_creation_failed");
                }

                // Mismo rol por defecto que el autorregistro: un administrador lo ajusta después.
                await users.AddToRoleAsync(user, Roles.LogisticsCoordinator);
            }

            if (!user.Active)
            {
                return RedirectWithError(returnUrl, "account_inactive");
            }

            var roles = await users.GetRolesAsync(user);
            var pair = await tokens.CreateTokensAsync(user, roles);

            // The frontend only receives the access token in the URL; the refresh token is
            // stored in the httpOnly cookie of the API (R-13).
            RefreshCookie.Append(request.HttpContext, pair.RefreshToken, jwt.Value);

            return TypedResults.Redirect(QueryHelpers.AddQueryString(returnUrl, new Dictionary<string, string?>
            {
                ["accessToken"] = pair.AccessToken
            }));
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "Falló el inicio de sesión externo con {Provider}", provider);
            return RedirectWithError(returnUrl, "oauth_failed");
        }
    }

    private static async Task<(string? Code, string? State, string? AppleUser)> ReadCallbackAsync(HttpRequest request)
    {
        var code = request.Query["code"].ToString();
        var state = request.Query["state"].ToString();
        string? appleUser = null;

        if (request.HasFormContentType)
        {
            var form = await request.ReadFormAsync();
            if (string.IsNullOrWhiteSpace(code)) code = form["code"].ToString();
            if (string.IsNullOrWhiteSpace(state)) state = form["state"].ToString();
            appleUser = form["user"].ToString();
        }

        return (code, state, appleUser);
    }

    private static async Task<JsonElement> ExchangeCodeAsync(
        IHttpClientFactory factory,
        OAuthProviderOptions settings,
        string code,
        string redirectUri)
    {
        using var client = factory.CreateClient(nameof(ExternalAuth));
        var form = new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["code"] = code,
            ["client_id"] = settings.ClientId,
            ["client_secret"] = settings.ClientSecret,
            ["redirect_uri"] = redirectUri,
            ["grant_type"] = "authorization_code"
        });

        using var response = await client.PostAsync(settings.TokenEndpoint, form);
        var body = await response.Content.ReadAsStringAsync();
        if (!response.IsSuccessStatusCode)
        {
            throw new InvalidOperationException($"Token endpoint respondió {(int)response.StatusCode}: {body}");
        }

        return JsonDocument.Parse(body).RootElement.Clone();
    }

    private static async Task<OAuthProfile> ReadProfileAsync(
        IHttpClientFactory factory,
        OAuthProviderOptions settings,
        JsonElement payload,
        string? appleUserJson)
    {
        // Apple no expone userinfo: los datos llegan en el id_token (JWT).
        if (payload.TryGetProperty("id_token", out var idToken) && idToken.ValueKind == JsonValueKind.String)
        {
            var claims = DecodeJwtPayload(idToken.GetString()!);
            if (claims is { } jwt)
            {
                var (firstName, lastName) = AppleName(appleUserJson);
                return new OAuthProfile(
                    Claim(jwt, "email"),
                    firstName ?? Claim(jwt, "given_name"),
                    lastName ?? Claim(jwt, "family_name"));
            }
        }

        if (!string.IsNullOrWhiteSpace(settings.UserInfoEndpoint) &&
            payload.TryGetProperty("access_token", out var accessToken) &&
            accessToken.ValueKind == JsonValueKind.String)
        {
            using var client = factory.CreateClient(nameof(ExternalAuth));
            using var request = new HttpRequestMessage(HttpMethod.Get, settings.UserInfoEndpoint);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken.GetString());

            using var response = await client.SendAsync(request);
            response.EnsureSuccessStatusCode();
            var body = await response.Content.ReadAsStringAsync();
            using var document = JsonDocument.Parse(body);
            var root = document.RootElement;

            return new OAuthProfile(
                String(root, "email"),
                String(root, "given_name") ?? String(root, "first_name"),
                String(root, "family_name") ?? String(root, "last_name"));
        }

        throw new InvalidOperationException("El proveedor no devolvió datos de perfil.");
    }

    private static (string? FirstName, string? LastName) AppleName(string? userJson)
    {
        if (string.IsNullOrWhiteSpace(userJson))
        {
            return (null, null);
        }

        try
        {
            using var document = JsonDocument.Parse(userJson);
            var name = document.RootElement.TryGetProperty("name", out var value) ? value : default;
            return (String(name, "firstName"), String(name, "lastName"));
        }
        catch (JsonException)
        {
            return (null, null);
        }
    }

    private static JsonElement? DecodeJwtPayload(string token)
    {
        var parts = token.Split('.');
        if (parts.Length < 2)
        {
            return null;
        }

        var payload = parts[1].Replace('-', '+').Replace('_', '/');
        payload = payload.PadRight(payload.Length + (4 - payload.Length % 4) % 4, '=');

        try
        {
            using var document = JsonDocument.Parse(Encoding.UTF8.GetString(Convert.FromBase64String(payload)));
            return document.RootElement.Clone();
        }
        catch (FormatException)
        {
            return null;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static string? Claim(JsonElement? element, string name) =>
        element is { } value ? String(value, name) : null;

    private static string? String(JsonElement element, string name) =>
        element.ValueKind == JsonValueKind.Object &&
        element.TryGetProperty(name, out var value) &&
        value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;

    private static string CallbackUri(HttpRequest request, string provider) =>
        $"{request.Scheme}://{request.Host}/api/auth/external/{provider.ToLowerInvariant()}/callback";

    /// <summary>Solo se permite volver al origen configurado del frontend.</summary>
    private static string SafeReturnUrl(string? returnUrl, string fallback)
    {
        if (string.IsNullOrWhiteSpace(returnUrl) ||
            !Uri.TryCreate(returnUrl, UriKind.Absolute, out var candidate) ||
            !Uri.TryCreate(fallback, UriKind.Absolute, out var allowed) ||
            !string.Equals(candidate.GetLeftPart(UriPartial.Authority), allowed.GetLeftPart(UriPartial.Authority), StringComparison.OrdinalIgnoreCase))
        {
            return fallback;
        }

        return candidate.ToString();
    }

    private static IResult RedirectWithError(string returnUrl, string error) =>
        TypedResults.Redirect(QueryHelpers.AddQueryString(returnUrl, "error", error));

    private static string RandomPassword()
    {
        // Cumple la política de Identity: mayúscula, minúscula, dígito y símbolo.
        return Convert.ToBase64String(RandomNumberGenerator.GetBytes(24)) + "aA1!";
    }

    private sealed record OAuthProfile(string? Email, string? FirstName, string? LastName);
}
