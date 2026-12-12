namespace Smart_Routes.Web.Email;

/// <summary>Modo local: no envía correo, solo deja constancia en el log.</summary>
public sealed class LogEmailSender(ILogger<LogEmailSender> logger) : IEmailDelivery
{
    public Task SendAsync(string email, string subject, string body, CancellationToken cancellationToken = default)
    {
        logger.LogWarning(
            "Correo no configurado. Mensaje para {Email} no enviado. Asunto: {Subject}. Contenido: {Body}",
            email,
            subject,
            body);
        return Task.CompletedTask;
    }
}
