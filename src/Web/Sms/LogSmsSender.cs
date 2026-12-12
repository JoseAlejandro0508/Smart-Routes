namespace Smart_Routes.Web.Sms;

/// <summary>
/// Modo local: no envía SMS, pero deja el código en el log. Permite probar el flujo
/// completo en la laptop sin contratar ningún proveedor.
/// </summary>
public sealed class LogSmsSender(ILogger<LogSmsSender> logger) : ISmsDelivery
{
    public Task SendAsync(string phoneNumber, string message, CancellationToken cancellationToken = default)
    {
        logger.LogWarning(
            "SMS no configurado. Mensaje para {Phone} no enviado. Contenido: {Message}",
            phoneNumber,
            message);
        return Task.CompletedTask;
    }
}
