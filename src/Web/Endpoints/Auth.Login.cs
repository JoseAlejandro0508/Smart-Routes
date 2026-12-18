using System.Security.Claims;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Infrastructure.Identity;
using Smart_Routes.Web.Auth;
using Smart_Routes.Web.Email;
using Smart_Routes.Web.Sms;

namespace Smart_Routes.Web.Endpoints;

/// <summary>Inicio de sesión con contraseña y segundo factor (TOTP o código de un solo uso).</summary>
public partial class Auth
{
    /// <summary>Valida credenciales y emite tokens, o un desafío de segundo factor (TOTP o SMS).</summary>
    public static async Task<IResult> Login(
        HttpContext httpContext,
        UserManager<ApplicationUser> users,
        TokenService tokens,
        VerificationCodeService codes,
        ISmsDelivery smsSender,
        IEmailDelivery emailSender,
        IOptions<SmsOptions> smsOptions,
        IOptions<EmailOptions> emailOptions,
        IHostEnvironment environment,
        ILogger<Auth> logger,
        LoginRequest request)
    {
        var user = await users.FindByEmailAsync(request.Email);
        if (user is null || !user.Active || !await users.CheckPasswordAsync(user, request.Password))
        {
            return TypedResults.Problem(title: "Credenciales inválidas", statusCode: StatusCodes.Status401Unauthorized);
        }

        if (!user.EmailConfirmed)
        {
            return TypedResults.Problem(
                title: "Confirma tu cuenta con el código de verificación antes de iniciar sesión",
                statusCode: StatusCodes.Status403Forbidden);
        }

        if (user.TwoFactorEnabled)
        {
            return TypedResults.Ok(new
            {
                requiresTwoFactor = true,
                channel = "totp",
                challengeToken = tokens.CreateTwoFactorChallenge(user, "totp")
            });
        }

        // Segundo factor por código: cuentas nuevas, el admin y cualquier cuenta que nunca se
        // haya usado (p. ej. una creada por un administrador). El canal se decide en tiempo de
        // envío: correo SMTP si está configurado, SMS con Twilio si lo está, o modo local.
        // El código es de un solo uso y queda persistido, así que sobrevive a un reinicio.
        if (user.SmsTwoFactorEnabled || user.LastLoginAt is null)
        {
            var delivery = ResolveDelivery(user, emailOptions.Value, smsOptions.Value);
            if (delivery.Destination is not null)
            {
                var code = await codes.IssueAsync(user.Id, VerificationPurpose.Login);
                await SendVerificationCodeAsync(
                    delivery, code, "inicio de sesión", emailSender, smsSender, logger);

                return TypedResults.Ok(new
                {
                    requiresTwoFactor = true,
                    channel = delivery.Channel,
                    challengeToken = tokens.CreateTwoFactorChallenge(user, "code"),
                    email = MaskEmail(user.Email ?? string.Empty),
                    phoneNumber = string.IsNullOrWhiteSpace(user.PhoneNumber) ? null : MaskPhone(user.PhoneNumber),
                    devCode = ShouldExposeDevCode(environment, emailOptions.Value, smsOptions.Value) ? code : null
                });
            }
        }

        await MarkLoginAsync(users, user);
        return TypedResults.Ok(await IssueTokens(httpContext, users, tokens, user));
    }

    /// <summary>Completa el segundo factor con el código del autenticador o el código SMS.</summary>
    public static async Task<IResult> VerifyTwoFactor(
        HttpContext httpContext,
        UserManager<ApplicationUser> users,
        TokenService tokens,
        VerificationCodeService codes,
        VerifyTwoFactorRequest request)
    {
        var principal = tokens.ValidateTwoFactorChallenge(request.ChallengeToken);
        var userId = principal?.FindFirstValue(ClaimTypes.NameIdentifier);
        if (userId is null)
        {
            return TypedResults.Unauthorized();
        }

        var user = await users.FindByIdAsync(userId);
        if (user is null || !user.Active)
        {
            return TypedResults.Unauthorized();
        }

        var method = principal!.FindFirst("method")?.Value;
        var valid = method is "code" or "sms"
            ? await codes.TryRedeemAsync(user.Id, VerificationPurpose.Login, request.Code?.Trim() ?? string.Empty)
            : method == "totp" &&
              await users.VerifyTwoFactorTokenAsync(user, TokenOptions.DefaultAuthenticatorProvider, request.Code);

        if (!valid)
        {
            return TypedResults.Problem(title: "Código de verificación inválido", statusCode: StatusCodes.Status401Unauthorized);
        }

        await MarkLoginAsync(users, user);
        return TypedResults.Ok(await IssueTokens(httpContext, users, tokens, user));
    }

    /// <summary>Reenvía el código del login por el canal configurado. El TOTP no necesita reenvío.</summary>
    public static async Task<IResult> ResendTwoFactor(
        UserManager<ApplicationUser> users,
        TokenService tokens,
        VerificationCodeService codes,
        ISmsDelivery smsSender,
        IEmailDelivery emailSender,
        IOptions<SmsOptions> smsOptions,
        IOptions<EmailOptions> emailOptions,
        IHostEnvironment environment,
        ILogger<Auth> logger,
        ResendTwoFactorRequest? request)
    {
        var principal = request?.ChallengeToken is null
            ? null
            : tokens.ValidateTwoFactorChallenge(request.ChallengeToken);
        var userId = principal?.FindFirstValue(ClaimTypes.NameIdentifier);

        if (userId is null || principal?.FindFirst("method")?.Value is not ("code" or "sms"))
        {
            return TypedResults.NoContent();
        }

        var user = await users.FindByIdAsync(userId);
        if (user is null || !user.Active)
        {
            return TypedResults.NoContent();
        }

        var delivery = ResolveDelivery(user, emailOptions.Value, smsOptions.Value);
        if (delivery.Destination is null)
        {
            return TypedResults.NoContent();
        }

        var code = await codes.IssueAsync(user.Id, VerificationPurpose.Login);
        await SendVerificationCodeAsync(
            delivery, code, "inicio de sesión", emailSender, smsSender, logger);

        return TypedResults.Ok(new
        {
            sent = true,
            channel = delivery.Channel,
            email = MaskEmail(user.Email ?? string.Empty),
            phoneNumber = string.IsNullOrWhiteSpace(user.PhoneNumber) ? null : MaskPhone(user.PhoneNumber),
            devCode = ShouldExposeDevCode(environment, emailOptions.Value, smsOptions.Value) ? code : null
        });
    }
}
