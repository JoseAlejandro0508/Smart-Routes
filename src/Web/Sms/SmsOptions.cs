namespace Smart_Routes.Web.Sms;

/// <summary>Configuración del envío de SMS para verificar la cuenta.</summary>
public sealed class SmsOptions
{
    /// <summary>Configuration section.</summary>
    public const string SectionName = "Sms";

    /// <summary>Proveedor: <c>Log</c> (local, sin coste) o <c>Twilio</c>.</summary>
    public string Provider { get; set; } = "Log";

    /// <summary>Account SID de Twilio.</summary>
    public string AccountSid { get; set; } = string.Empty;

    /// <summary>Auth token de Twilio.</summary>
    public string AuthToken { get; set; } = string.Empty;

    /// <summary>Número remitente de Twilio en formato internacional.</summary>
    public string From { get; set; } = string.Empty;

    /// <summary>Indica si hay un proveedor real completamente configurado.</summary>
    public bool UsesRealProvider =>
        Provider.Equals("Twilio", StringComparison.OrdinalIgnoreCase) &&
        !string.IsNullOrWhiteSpace(AccountSid) &&
        !string.IsNullOrWhiteSpace(AuthToken) &&
        !string.IsNullOrWhiteSpace(From);
}
