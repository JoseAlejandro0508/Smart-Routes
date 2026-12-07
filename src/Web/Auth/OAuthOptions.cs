namespace Smart_Routes.Web.Auth;

/// <summary>
/// Configuración del inicio de sesión con proveedores externos (Google, Facebook, Apple).
/// Cada proveedor solo se habilita cuando tiene <see cref="OAuthProviderOptions.ClientId"/>
/// y <see cref="OAuthProviderOptions.ClientSecret"/>; sin credenciales el botón del
/// frontend permanece deshabilitado y el endpoint de arranque responde 404.
/// </summary>
public sealed class OAuthOptions
{
    public const string SectionName = "OAuth";

    /// <summary>URL del frontend a la que se redirige con los tokens al terminar.</summary>
    public string FrontendCallbackUrl { get; set; } = "http://localhost:5173/auth/callback";

    public OAuthProviderOptions Google { get; set; } = new()
    {
        AuthorizationEndpoint = "https://accounts.google.com/o/oauth2/v2/auth",
        TokenEndpoint = "https://oauth2.googleapis.com/token",
        UserInfoEndpoint = "https://openidconnect.googleapis.com/v1/userinfo",
        Scopes = "openid email profile"
    };

    public OAuthProviderOptions Facebook { get; set; } = new()
    {
        AuthorizationEndpoint = "https://www.facebook.com/v19.0/dialog/oauth",
        TokenEndpoint = "https://graph.facebook.com/v19.0/oauth/access_token",
        UserInfoEndpoint = "https://graph.facebook.com/me?fields=id,name,email,first_name,last_name",
        Scopes = "email public_profile"
    };

    public OAuthProviderOptions Apple { get; set; } = new()
    {
        AuthorizationEndpoint = "https://appleid.apple.com/auth/authorize",
        TokenEndpoint = "https://appleid.apple.com/auth/token",
        UserInfoEndpoint = string.Empty,
        Scopes = "name email",
        ResponseModeFormPost = true
    };

    /// <summary>Devuelve la configuración del proveedor (en minúsculas) o <c>null</c>.</summary>
    public OAuthProviderOptions? For(string provider) => provider.ToLowerInvariant() switch
    {
        "google" => Google,
        "facebook" => Facebook,
        "apple" => Apple,
        _ => null
    };

    /// <summary>Indica qué proveedores tienen credenciales completas.</summary>
    public IReadOnlyDictionary<string, bool> Availability() => new Dictionary<string, bool>
    {
        ["google"] = Google.IsConfigured,
        ["facebook"] = Facebook.IsConfigured,
        ["apple"] = Apple.IsConfigured
    };
}

/// <summary>Credenciales y endpoints de un proveedor OAuth.</summary>
public sealed class OAuthProviderOptions
{
    public string ClientId { get; set; } = string.Empty;

    /// <summary>
    /// Secreto de cliente. En Apple es un JWT firmado con la clave privada (.p8);
    /// se acepta ya generado para no acoplar el backend a la criptografía de Apple.
    /// </summary>
    public string ClientSecret { get; set; } = string.Empty;

    public string AuthorizationEndpoint { get; set; } = string.Empty;

    public string TokenEndpoint { get; set; } = string.Empty;

    public string UserInfoEndpoint { get; set; } = string.Empty;

    public string Scopes { get; set; } = "openid email profile";

    /// <summary>Apple exige <c>response_mode=form_post</c> (callback por POST).</summary>
    public bool ResponseModeFormPost { get; set; }

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(ClientId) &&
        !string.IsNullOrWhiteSpace(ClientSecret) &&
        !string.IsNullOrWhiteSpace(AuthorizationEndpoint) &&
        !string.IsNullOrWhiteSpace(TokenEndpoint);
}
