namespace Smart_Routes.Web.Email;

/// <summary>Configuración del envío de códigos por correo electrónico (SMTP).</summary>
public sealed class EmailOptions
{
    /// <summary>Configuration section.</summary>
    public const string SectionName = "Email";

    /// <summary>Proveedor: <c>Log</c> (local, sin coste) o <c>Smtp</c>.</summary>
    public string Provider { get; set; } = "Log";

    /// <summary>Servidor SMTP (Gmail: smtp.gmail.com).</summary>
    public string Host { get; set; } = "smtp.gmail.com";

    /// <summary>Puerto SMTP (Gmail con STARTTLS: 587).</summary>
    public int Port { get; set; } = 587;

    /// <summary>Usa STARTTLS/SSL al conectar.</summary>
    public bool UseStartTls { get; set; } = true;

    /// <summary>Usuario SMTP; en Gmail es la dirección completa.</summary>
    public string UserName { get; set; } = string.Empty;

    /// <summary>Contraseña de aplicación de Gmail (no la contraseña normal).</summary>
    public string Password { get; set; } = string.Empty;

    /// <summary>Remitente visible; si está vacío se usa <see cref="UserName"/>.</summary>
    public string FromAddress { get; set; } = string.Empty;

    /// <summary>Nombre visible del remitente.</summary>
    public string FromName { get; set; } = "Smart Routes";

    /// <summary>Indica si hay un proveedor real completamente configurado.</summary>
    public bool UsesRealProvider =>
        Provider.Equals("Smtp", StringComparison.OrdinalIgnoreCase) &&
        !string.IsNullOrWhiteSpace(Host) &&
        !string.IsNullOrWhiteSpace(UserName) &&
        !string.IsNullOrWhiteSpace(Password) &&
        (!string.IsNullOrWhiteSpace(FromAddress) || !string.IsNullOrWhiteSpace(UserName));
}
