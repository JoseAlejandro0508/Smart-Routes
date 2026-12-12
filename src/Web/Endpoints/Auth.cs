using Smart_Routes.Web.Auth;

namespace Smart_Routes.Web.Endpoints;

/// <summary>
/// Endpoints de autenticación bajo <c>/api/auth</c>: sesión, segundo factor, registro y
/// recuperación de contraseña.
/// </summary>
/// <remarks>
/// Cada responsabilidad vive en su propio archivo parcial para mantener un único motivo de
/// cambio por archivo:
/// <list type="bullet">
/// <item><c>Auth.Login.cs</c>: inicio de sesión y segundo factor.</item>
/// <item><c>Auth.Session.cs</c>: refresco de tokens, usuario actual y cierre de sesión.</item>
/// <item><c>Auth.Registration.cs</c>: alta y verificación de cuentas.</item>
/// <item><c>Auth.Password.cs</c>: cambio y recuperación de contraseña.</item>
/// <item><c>Auth.Delivery.cs</c>: envío del código y utilidades de teléfono/correo.</item>
/// <item><c>Auth.Contracts.cs</c>: contratos de entrada y salida.</item>
/// </list>
/// </remarks>
public partial class Auth : IEndpointGroup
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
}
