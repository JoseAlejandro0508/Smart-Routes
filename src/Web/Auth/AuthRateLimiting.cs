using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Smart_Routes.Web.Auth;

/// <summary>Limits of the rate limiter that protects the credential endpoints (R-13).</summary>
public sealed class AuthRateLimitOptions
{
    /// <summary>Configuration section.</summary>
    public const string SectionName = "RateLimiting";

    /// <summary>Login attempts allowed per window and client.</summary>
    public int LoginPermitLimit { get; set; } = 5;

    /// <summary>Requests allowed per window and client on the other credential endpoints (2FA, forgot, reset).</summary>
    public int AuthPermitLimit { get; set; } = 20;

    /// <summary>Length of the window in seconds.</summary>
    public int WindowSeconds { get; set; } = 60;
}

/// <summary>
/// Rate limiting of the auth endpoints (R-13): a fixed window per client IP answers
/// <c>429 Too Many Requests</c> when the limit is reached, which slows down password and 2FA
/// code guessing. The limit is per IP because the body cannot be read before the endpoint runs.
/// </summary>
public static class AuthRateLimiting
{
    /// <summary>Policy of the 2FA, forgot and reset endpoints.</summary>
    public const string AuthPolicy = "auth";

    /// <summary>Stricter policy of the login endpoint.</summary>
    public const string LoginPolicy = "login";

    /// <summary>Registers the limiter with its two policies and the 429 response.</summary>
    public static IServiceCollection AddAuthRateLimiting(this IServiceCollection services, IConfiguration configuration)
    {
        var options = configuration.GetSection(AuthRateLimitOptions.SectionName).Get<AuthRateLimitOptions>()
            ?? new AuthRateLimitOptions();

        services.AddRateLimiter(limiter =>
        {
            limiter.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

            limiter.AddPolicy(AuthPolicy, context => Partition(context, options.AuthPermitLimit, options));
            limiter.AddPolicy(LoginPolicy, context => Partition(context, options.LoginPermitLimit, options));

            limiter.OnRejected = async (context, cancellationToken) =>
            {
                context.HttpContext.Response.StatusCode = StatusCodes.Status429TooManyRequests;
                await context.HttpContext.Response.WriteAsJsonAsync(
                    new ProblemDetails
                    {
                        Status = StatusCodes.Status429TooManyRequests,
                        Title = "Too many requests",
                        Detail = "Demasiados intentos. Espere un momento antes de reintentar.",
                        Type = "https://tools.ietf.org/html/rfc9110#section-15.5.12"
                    },
                    cancellationToken);
            };
        });

        return services;
    }

    private static RateLimitPartition<string> Partition(HttpContext context, int permitLimit, AuthRateLimitOptions options) =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = permitLimit,
                Window = TimeSpan.FromSeconds(options.WindowSeconds),
                QueueLimit = 0
            });
}
