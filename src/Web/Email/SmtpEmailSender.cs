using System.Net;
using System.Net.Mail;
using Microsoft.Extensions.Options;

namespace Smart_Routes.Web.Email;

/// <summary>Envía el código por SMTP (Gmail, Outlook o cualquier servidor compatible).</summary>
public sealed class SmtpEmailSender(IOptions<EmailOptions> options, ILogger<SmtpEmailSender> logger) : IEmailDelivery
{
    public async Task SendAsync(string email, string subject, string body, CancellationToken cancellationToken = default)
    {
        var settings = options.Value;
        var from = string.IsNullOrWhiteSpace(settings.FromAddress) ? settings.UserName : settings.FromAddress;

        using var message = new MailMessage
        {
            From = new MailAddress(from, settings.FromName),
            Subject = subject,
            Body = body,
            IsBodyHtml = false
        };
        message.To.Add(email);

        using var client = new SmtpClient(settings.Host, settings.Port)
        {
            EnableSsl = settings.UseStartTls,
            DeliveryMethod = SmtpDeliveryMethod.Network,
            UseDefaultCredentials = false,
            Credentials = new NetworkCredential(settings.UserName, settings.Password),
            Timeout = 20_000
        };

        await client.SendMailAsync(message, cancellationToken);
        logger.LogInformation("Correo de verificación enviado a {Email}.", email);
    }
}
