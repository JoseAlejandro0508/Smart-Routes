using System.Text.RegularExpressions;
using Smart_Routes.Infrastructure.Identity;
using Smart_Routes.Web.Email;
using Smart_Routes.Web.Sms;

namespace Smart_Routes.Web.Endpoints;

/// <summary>Envío de códigos de verificación y utilidades de teléfono/correo compartidas.</summary>
public partial class Auth
{
    private static bool ShouldExposeDevCode(
        IHostEnvironment environment,
        EmailOptions emailOptions,
        SmsOptions smsOptions) =>
        // En la máquina de desarrollo el código se muestra siempre en pantalla:
        // el correo puede fallar, tardar o acabar en spam y el flujo no debe quedar bloqueado.
        environment.IsDevelopment() ||
        (!emailOptions.UsesRealProvider &&
         !smsOptions.UsesRealProvider &&
         environment.IsEnvironment("Testing"));

    /// <summary>Normaliza el teléfono a formato E.164 (+ y dígitos).</summary>
    internal static string NormalizePhone(string? phone)
    {
        var digits = new string((phone ?? string.Empty).Where(c => char.IsDigit(c) || c == '+').ToArray());
        return digits.StartsWith('+')
            ? "+" + digits[1..].Replace("+", string.Empty)
            : digits.Replace("+", string.Empty);
    }

    /// <summary>Solo se aceptan números E.164 (lada internacional y entre 8 y 15 dígitos).</summary>
    internal static bool IsValidPhone(string phone) =>
        Regex.IsMatch(phone, @"^\+[1-9]\d{7,14}$");

    /// <summary>Muestra el teléfono parcialmente enmascarado al frontend.</summary>
    private static string MaskPhone(string phone) =>
        phone.Length <= 4 ? phone : $"{phone[..Math.Min(3, phone.Length)]}••••{phone[^4..]}";

    /// <summary>Muestra el correo parcialmente enmascarado al frontend.</summary>
    private static string MaskEmail(string email)
    {
        var at = email.IndexOf('@');
        return at <= 1
            ? email
            : $"{email[..Math.Min(2, at)]}***{email[at..]}";
    }

    /// <summary>
    /// Decide por dónde viaja el código: SMTP si hay credenciales, después Twilio si las hay y,
    /// sin proveedores reales, modo local (el código se muestra en pantalla y en el log).
    /// </summary>
    private static CodeDelivery ResolveDelivery(
        ApplicationUser user,
        EmailOptions emailOptions,
        SmsOptions smsOptions)
    {
        var email = string.IsNullOrWhiteSpace(user.Email) ? null : user.Email;
        var phone = string.IsNullOrWhiteSpace(user.PhoneNumber) ? null : user.PhoneNumber;

        if (email is not null && emailOptions.UsesRealProvider)
        {
            return new CodeDelivery("email", email, MaskEmail(email));
        }

        if (phone is not null && smsOptions.UsesRealProvider)
        {
            return new CodeDelivery("sms", phone, MaskPhone(phone));
        }

        return email is not null
            ? new CodeDelivery("local", email, MaskEmail(email))
            : new CodeDelivery("local", phone, phone is null ? null : MaskPhone(phone));
    }

    private static IResult InvalidVerificationCode() =>
        TypedResults.Problem(
            title: "Código inválido o expirado",
            statusCode: StatusCodes.Status400BadRequest);

    private static async Task SendVerificationCodeAsync(
        CodeDelivery delivery,
        string code,
        string purpose,
        IEmailDelivery emailSender,
        ISmsDelivery smsSender,
        ILogger<Auth> logger)
    {
        logger.LogInformation(
            "Código {Purpose} por {Channel} para {Destination}: {Code}",
            purpose,
            delivery.Channel,
            delivery.Destination,
            code);

        try
        {
            const string smsBody = "Smart Routes: tu código de verificación es {0}. Caduca en 10 minutos.";

            if (delivery.Channel == "email")
            {
                await emailSender.SendAsync(
                    delivery.Destination!,
                    "Smart Routes: tu código de verificación",
                    string.Format(smsBody, code));
            }
            else if (delivery.Channel == "sms")
            {
                await smsSender.SendAsync(delivery.Destination!, string.Format(smsBody, code));
            }
        }
        catch (Exception exception)
        {
            // Un proveedor caído no debe tirar el flujo: el usuario puede pedir otro código.
            logger.LogError(
                exception,
                "No se pudo enviar el código {Purpose} a {Destination}.",
                purpose,
                delivery.Destination);
        }
    }

    private sealed record CodeDelivery(string Channel, string? Destination, string? MaskedDestination);
}
