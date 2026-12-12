namespace Smart_Routes.Web.Endpoints;

/// <summary>Contratos de entrada y salida de los endpoints de autenticación.</summary>
public partial class Auth
{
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
}
