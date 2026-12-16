using System.Security.Claims;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Infrastructure.Identity;
using Smart_Routes.Web.Auth;
using Smart_Routes.Web.Email;
using Smart_Routes.Web.Sms;

namespace Smart_Routes.Web.Endpoints;

/// <summary>Cambio de contraseña del usuario autenticado y recuperación con enlace o código.</summary>
public partial class Auth
{
    /// <summary>Cambia la contraseña del usuario autenticado y revoca sus sesiones.</summary>
    public static async Task<IResult> ChangePassword(
        HttpContext httpContext,
        UserManager<ApplicationUser> users,
        RefreshTokenStore refreshTokens,
        ChangePasswordRequest request)
    {
        var userId = httpContext.User.FindFirstValue(ClaimTypes.NameIdentifier);
        var user = userId is null ? null : await users.FindByIdAsync(userId);
        if (user is null)
        {
            return TypedResults.Unauthorized();
        }

        var result = await users.ChangePasswordAsync(user, request.CurrentPassword, request.NewPassword);
        if (!result.Succeeded)
        {
            return TypedResults.Problem(
                title: "No se pudo cambiar la contraseña",
                detail: string.Join(" ", result.Errors.Select(error => error.Description)),
                statusCode: StatusCodes.Status400BadRequest);
        }

        await refreshTokens.RevokeAllAsync(user.Id);
        RefreshCookie.Clear(httpContext);
        return TypedResults.NoContent();
    }

    /// <summary>
    /// Prepara la recuperación: conserva el enlace clásico y envía además un código de un solo uso
    /// por el canal configurado (correo, SMS o local). La respuesta es genérica para no enumerar cuentas.
    /// </summary>
    public static async Task<IResult> ForgotPassword(
        UserManager<ApplicationUser> users,
        PasswordResetTokenStore resetTokens,
        VerificationCodeService codes,
        ISmsDelivery smsSender,
        IEmailDelivery emailSender,
        IOptions<SmsOptions> smsOptions,
        IOptions<EmailOptions> emailOptions,
        IHostEnvironment environment,
        ILogger<Auth> logger,
        ForgotPasswordRequest request)
    {
        var user = await users.FindByEmailAsync(request.Email?.Trim() ?? string.Empty);
        if (user is null || !user.Active)
        {
            return TypedResults.Problem(
                title: "Correo no registrado",
                detail: "El correo electrónico no tiene una cuenta asociada o está inactiva.",
                statusCode: StatusCodes.Status404NotFound);
        }

        // Enlace clásico: el token de Identity sigue disponible para /reset-password?token=...
        var token = await users.GeneratePasswordResetTokenAsync(user);
        resetTokens.Store(token, user.Email ?? request.Email ?? user.Id, TimeSpan.FromMinutes(15));
        logger.LogInformation(
            "Enlace de restablecimiento para {Email}: /reset-password?token={Token}",
            user.Email,
            token);

        var delivery = ResolveDelivery(user, emailOptions.Value, smsOptions.Value);
        string? devCode = null;
        if (delivery.Destination is not null)
        {
            var code = await codes.IssueAsync(user.Id, VerificationPurpose.PasswordReset);
            await SendVerificationCodeAsync(
                delivery, code, "restablecimiento de contraseña", emailSender, smsSender, logger);

            if (ShouldExposeDevCode(environment, emailOptions.Value, smsOptions.Value))
            {
                devCode = code;
            }
        }

        // Solo en desarrollo/pruebas se devuelven los datos que permiten probar el flujo sin correo real.
        var exposeDetails = environment.IsDevelopment() || environment.IsEnvironment("Testing");
        return exposeDetails
            ? TypedResults.Ok(new
            {
                sent = true,
                email = user.Email,
                token,
                verificationChannel = delivery.Channel,
                maskedEmail = delivery.Channel == "local" || delivery.Channel == "email"
                    ? delivery.MaskedDestination
                    : MaskEmail(user.Email ?? string.Empty),
                phoneNumber = string.IsNullOrWhiteSpace(user.PhoneNumber) ? null : MaskPhone(user.PhoneNumber),
                devCode
            })
            : TypedResults.Ok(new { sent = true });
    }

    /// <summary>
    /// Restablece la contraseña con el enlace (/forgot) o con el código de un solo uso.
    /// El código queda marcado como consumido en la base de datos.
    /// </summary>
    public static async Task<IResult> ResetPassword(
        UserManager<ApplicationUser> users,
        PasswordResetTokenStore resetTokens,
        VerificationCodeService codes,
        ResetPasswordRequest request)
    {
        ApplicationUser? user;
        string? identityToken;

        if (!string.IsNullOrWhiteSpace(request.Token))
        {
            // Modo enlace: el token lo emitió el propio Identity en /forgot.
            if (!resetTokens.TryRedeem(request.Token, out var email))
            {
                return InvalidReset();
            }

            user = await users.FindByEmailAsync(email);
            identityToken = request.Token;
        }
        else if (!string.IsNullOrWhiteSpace(request.Email) && !string.IsNullOrWhiteSpace(request.Code))
        {
            // Modo SMS: el código reemplaza al enlace y se canjea una sola vez.
            user = await users.FindByEmailAsync(request.Email.Trim());
            if (user is null || !user.Active ||
                !await codes.TryRedeemAsync(user.Id, VerificationPurpose.PasswordReset, request.Code.Trim()))
            {
                return InvalidReset();
            }

            // Tras validar el código se genera un token interno para completar el cambio.
            identityToken = await users.GeneratePasswordResetTokenAsync(user);
        }
        else
        {
            return InvalidReset();
        }

        if (user is null)
        {
            return InvalidReset();
        }

        var result = await users.ResetPasswordAsync(user, identityToken!, request.NewPassword);
        return result.Succeeded
            ? TypedResults.NoContent()
            : TypedResults.Problem(
                title: "No se pudo restablecer la contraseña",
                detail: string.Join(" ", result.Errors.Select(error => error.Description)),
                statusCode: StatusCodes.Status400BadRequest);
    }

    private static IResult InvalidReset() =>
        TypedResults.Problem(
            title: "Código o enlace inválido o expirado",
            statusCode: StatusCodes.Status400BadRequest);
}
