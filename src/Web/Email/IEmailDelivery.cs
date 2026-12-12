namespace Smart_Routes.Web.Email;

/// <summary>Entrega de mensajes de verificación por correo electrónico.</summary>
public interface IEmailDelivery
{
    /// <summary>Envía un mensaje de texto plano al correo indicado.</summary>
    Task SendAsync(string email, string subject, string body, CancellationToken cancellationToken = default);
}
