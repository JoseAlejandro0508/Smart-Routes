using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Infrastructure.Identity;
using Smart_Routes.Web.Auth;
using Smart_Routes.Web.Email;
using Smart_Routes.Web.Sms;

namespace Smart_Routes.Web.Endpoints;

/// <summary>Alta de cuentas, verificación del correo/teléfono y disponibilidad del correo.</summary>
public partial class Auth
{
    /// <summary>Registra una cuenta sin rol; se activa al confirmar el código enviado por correo o SMS.</summary>
    public static async Task<IResult> Register(
        UserManager<ApplicationUser> users,
        VerificationCodeService codes,
        ISmsDelivery smsSender,
        IEmailDelivery emailSender,
        IOptions<SmsOptions> smsOptions,
        IOptions<EmailOptions> emailOptions,
        IHostEnvironment environment,
        ILogger<Auth> logger,
        RegisterRequest request)
    {
        // El teléfono es opcional: el correo siempre recibe el código.
        var phone = NormalizePhone(request.PhoneNumber);
        if (!string.IsNullOrWhiteSpace(phone) && !IsValidPhone(phone))
        {
            return TypedResults.ValidationProblem(new Dictionary<string, string[]>
            {
                ["phoneNumber"] = ["Escribe un número válido con lada internacional, p. ej. +52 55 1234 5678."]
            });
        }

        var parts = request.Name.Trim().Split(' ', 2, StringSplitOptions.RemoveEmptyEntries);
        var user = new ApplicationUser
        {
            UserName = request.Email,
            Email = request.Email,
            PhoneNumber = string.IsNullOrWhiteSpace(phone) ? null : phone,
            // La cuenta se activa al canjear el código enviado por correo o SMS.
            EmailConfirmed = false,
            FirstName = parts.ElementAtOrDefault(0),
            LastName = parts.ElementAtOrDefault(1)
        };

        var result = await users.CreateAsync(user, request.Password);
        if (!result.Succeeded)
        {
            return TypedResults.ValidationProblem(result.Errors
                .GroupBy(error => error.Code)
                .ToDictionary(group => group.Key, group => group.Select(error => error.Description).ToArray()));
        }

        var delivery = ResolveDelivery(user, emailOptions.Value, smsOptions.Value);
        var code = await codes.IssueAsync(user.Id, VerificationPurpose.Registration);
        await SendVerificationCodeAsync(
            delivery, code, "verificación de cuenta", emailSender, smsSender, logger);

        return TypedResults.Created("/api/auth/register/verify", new
        {
            id = user.Id,
            requiresVerification = true,
            verificationChannel = delivery.Channel,
            email = MaskEmail(user.Email ?? string.Empty),
            phoneNumber = string.IsNullOrWhiteSpace(user.PhoneNumber) ? null : MaskPhone(user.PhoneNumber),
            expiresInMinutes = (int)VerificationCodeService.Lifetime.TotalMinutes,
            // Sin proveedor real el código se muestra en el frontend para poder probar el flujo.
            devCode = ShouldExposeDevCode(environment, emailOptions.Value, smsOptions.Value) ? code : null
        });
    }

    /// <summary>Confirma la cuenta con el código recibido y asigna el rol de coordinador.</summary>
    public static async Task<IResult> VerifyRegistration(
        UserManager<ApplicationUser> users,
        RoleManager<IdentityRole> roles,
        VerificationCodeService codes,
        VerifyRegistrationRequest request)
    {
        var email = request.Email?.Trim() ?? string.Empty;
        var user = await users.FindByEmailAsync(email);
        if (user is null)
        {
            return InvalidVerificationCode();
        }

        if (user.EmailConfirmed)
        {
            return TypedResults.Ok(new { id = user.Id });
        }

        if (!await codes.TryRedeemAsync(
                user.Id,
                VerificationPurpose.Registration,
                request.Code?.Trim() ?? string.Empty))
        {
            return InvalidVerificationCode();
        }

        user.EmailConfirmed = true;
        if (!string.IsNullOrWhiteSpace(user.PhoneNumber))
        {
            user.PhoneNumberConfirmed = true;
        }
        // Desde ahora el login pide un código de un solo uso por el canal configurado.
        user.SmsTwoFactorEnabled = true;
        var result = await users.UpdateAsync(user);
        if (!result.Succeeded)
        {
            return TypedResults.ValidationProblem(result.Errors
                .GroupBy(error => error.Code)
                .ToDictionary(group => group.Key, group => group.Select(error => error.Description).ToArray()));
        }

        // El rol puede no existir si el seed no se ejecutó (p. ej. en un entorno limpio).
        if (!await roles.RoleExistsAsync(Roles.LogisticsCoordinator))
        {
            await roles.CreateAsync(new IdentityRole(Roles.LogisticsCoordinator));
        }

        await users.AddToRoleAsync(user, Roles.LogisticsCoordinator);
        return TypedResults.Ok(new { id = user.Id });
    }

    /// <summary>Reenvía un código nuevo. La respuesta es genérica para no enumerar cuentas.</summary>
    public static async Task<IResult> ResendRegistrationCode(
        UserManager<ApplicationUser> users,
        VerificationCodeService codes,
        ISmsDelivery smsSender,
        IEmailDelivery emailSender,
        IOptions<SmsOptions> smsOptions,
        IOptions<EmailOptions> emailOptions,
        IHostEnvironment environment,
        ILogger<Auth> logger,
        ResendCodeRequest request)
    {
        var user = await users.FindByEmailAsync(request.Email?.Trim() ?? string.Empty);
        if (user is null || user.EmailConfirmed)
        {
            return TypedResults.Ok(new { sent = true });
        }

        var delivery = ResolveDelivery(user, emailOptions.Value, smsOptions.Value);
        if (delivery.Destination is null)
        {
            return TypedResults.Ok(new { sent = true });
        }

        var code = await codes.IssueAsync(user.Id, VerificationPurpose.Registration);
        await SendVerificationCodeAsync(
            delivery, code, "verificación de cuenta", emailSender, smsSender, logger);

        return TypedResults.Ok(new
        {
            sent = true,
            verificationChannel = delivery.Channel,
            email = MaskEmail(user.Email ?? string.Empty),
            phoneNumber = string.IsNullOrWhiteSpace(user.PhoneNumber) ? null : MaskPhone(user.PhoneNumber),
            devCode = ShouldExposeDevCode(environment, emailOptions.Value, smsOptions.Value) ? code : null
        });
    }

    /// <summary>Dice al formulario de registro si un correo sigue disponible, en tiempo real.</summary>
    public static async Task<IResult> EmailAvailable(UserManager<ApplicationUser> users, string? email)
    {
        var normalized = email?.Trim();
        if (string.IsNullOrWhiteSpace(normalized) || !new EmailAddressAttribute().IsValid(normalized))
        {
            return TypedResults.ValidationProblem(new Dictionary<string, string[]>
            {
                ["email"] = ["Escribe un correo válido."]
            });
        }

        var user = await users.FindByEmailAsync(normalized);
        return TypedResults.Ok(new { available = user is null });
    }
}
