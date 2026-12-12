using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Infrastructure.Identity;
using Smart_Routes.Web.Auth;
using Smart_Routes.Web.Email;
using Smart_Routes.Web.Sms;

namespace Smart_Routes.Web.Endpoints;

/// <summary>Endpoints de sesión: login, refresco, usuario actual, logout y cambio de contraseña.</summary>
public class Auth : IEndpointGroup
{
    public static string RoutePrefix => "/api/auth";

    public static void Map(RouteGroupBuilder groupBuilder)
    {
        // Credential endpoints are rate limited (R-13): the limiter answers 429 when the limit is hit.
        groupBuilder.MapPost(Login, "login").RequireRateLimiting(AuthRateLimiting.LoginPolicy);
        groupBuilder.MapPost(VerifyTwoFactor, "2fa/verify").RequireRateLimiting(AuthRateLimiting.AuthPolicy);
        groupBuilder.MapPost(ResendTwoFactor, "2fa/resend").RequireRateLimiting(AuthRateLimiting.AuthPolicy);
        groupBuilder.MapPost(Refresh, "refresh");
        groupBuilder.MapGet(Me, "me").RequireAuthorization();
        groupBuilder.MapPost(Logout, "logout").RequireAuthorization();
        groupBuilder.MapPost(ChangePassword, "change-password").RequireAuthorization();
        groupBuilder.MapPost(Register, "register").RequireRateLimiting(AuthRateLimiting.AuthPolicy);
        groupBuilder.MapGet(EmailAvailable, "email-available").RequireRateLimiting(AuthRateLimiting.AuthPolicy);
        groupBuilder.MapPost(VerifyRegistration, "register/verify").RequireRateLimiting(AuthRateLimiting.LoginPolicy);
        groupBuilder.MapPost(ResendRegistrationCode, "register/resend").RequireRateLimiting(AuthRateLimiting.AuthPolicy);
        groupBuilder.MapPost(ForgotPassword, "forgot").RequireRateLimiting(AuthRateLimiting.AuthPolicy);
        groupBuilder.MapPost(ResetPassword, "reset").RequireRateLimiting(AuthRateLimiting.AuthPolicy);
    }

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

    /// <summary>Canjea un token de refresco (cuerpo o cookie httpOnly) y rota ambos tokens.</summary>
    public static async Task<IResult> Refresh(
        HttpContext httpContext,
        UserManager<ApplicationUser> users,
        RefreshTokenStore refreshTokens,
        TokenService tokens,
        RefreshRequest? request)
    {
        // The browser sends the httpOnly cookie; non-browser clients can still send the body.
        var token = request?.RefreshToken ?? RefreshCookie.Read(httpContext);
        if (string.IsNullOrWhiteSpace(token))
        {
            return TypedResults.Unauthorized();
        }

        var userId = await refreshTokens.RedeemAsync(token);
        if (userId is null)
        {
            RefreshCookie.Clear(httpContext);
            return TypedResults.Unauthorized();
        }

        var user = await users.FindByIdAsync(userId);
        if (user is null || !user.Active)
        {
            return TypedResults.Unauthorized();
        }

        return TypedResults.Ok(await IssueTokens(httpContext, users, tokens, user));
    }

    /// <summary>Devuelve el usuario autenticado y su rol principal.</summary>
    public static async Task<IResult> Me(
        HttpContext httpContext,
        UserManager<ApplicationUser> users)
    {
        var userId = httpContext.User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (userId is null)
        {
            return TypedResults.Unauthorized();
        }

        var user = await users.FindByIdAsync(userId);
        if (user is null || !user.Active)
        {
            return TypedResults.Unauthorized();
        }

        var roles = await users.GetRolesAsync(user);
        return TypedResults.Ok(new UserResponse(
            user.Id,
            TokenService.DisplayName(user),
            user.Email ?? string.Empty,
            roles.FirstOrDefault() ?? string.Empty));
    }

    /// <summary>Revoca el token de refresco indicado (cuerpo o cookie), o todos los del usuario.</summary>
    public static async Task<IResult> Logout(
        HttpContext httpContext,
        RefreshTokenStore refreshTokens,
        LogoutRequest? request)
    {
        var token = request?.RefreshToken ?? RefreshCookie.Read(httpContext);
        if (!string.IsNullOrWhiteSpace(token))
        {
            await refreshTokens.RevokeAsync(token);
        }
        else
        {
            var userId = httpContext.User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (userId is not null)
            {
                await refreshTokens.RevokeAllAsync(userId);
            }
        }

        RefreshCookie.Clear(httpContext);
        return TypedResults.NoContent();
    }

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
            return TypedResults.Ok(new { sent = true });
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

    /// <summary>
    /// Marca el inicio de sesión como completado. A partir de ahí la cuenta deja de pedir el
    /// código de "primer uso" (el segundo factor configurado sigue aplicándose).
    /// </summary>
    private static async Task MarkLoginAsync(UserManager<ApplicationUser> users, ApplicationUser user)
    {
        user.LastLoginAt = DateTimeOffset.UtcNow;

        // La marca es informativa: si no se pudiera guardar, el inicio de sesión no se bloquea.
        await users.UpdateAsync(user);
    }

    private static async Task<object> IssueTokens(
        HttpContext httpContext,
        UserManager<ApplicationUser> users,
        TokenService tokens,
        ApplicationUser user)
    {
        var roles = await users.GetRolesAsync(user);
        var pair = await tokens.CreateTokensAsync(user, roles);

        // The refresh token also travels in an httpOnly cookie (R-13); the body keeps it for
        // clients that cannot use cookies (the current frontend can switch to the cookie).
        var jwt = httpContext.RequestServices.GetRequiredService<Microsoft.Extensions.Options.IOptions<JwtOptions>>().Value;
        RefreshCookie.Append(httpContext, pair.RefreshToken, jwt);

        return new
        {
            accessToken = pair.AccessToken,
            refreshToken = pair.RefreshToken,
            expiresIn = pair.ExpiresIn,
            tokenType = "Bearer"
        };
    }
}

public sealed record LoginRequest(string Email, string Password);
public sealed record VerifyTwoFactorRequest(string ChallengeToken, string Code);
public sealed record ResendTwoFactorRequest(string? ChallengeToken);
public sealed record RefreshRequest(string RefreshToken);
public sealed record LogoutRequest(string? RefreshToken);
public sealed record ChangePasswordRequest(string CurrentPassword, string NewPassword);
public sealed record RegisterRequest(string Name, string Email, string Password, string? PhoneNumber);
public sealed record VerifyRegistrationRequest(string Email, string Code);
public sealed record ResendCodeRequest(string Email);
public sealed record ForgotPasswordRequest(string Email);
public sealed record ResetPasswordRequest(string? Token, string? Email, string? Code, string NewPassword);
public sealed record UserResponse(string Id, string Name, string Email, string Role);
