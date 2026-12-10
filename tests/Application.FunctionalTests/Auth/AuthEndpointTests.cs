using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Smart_Routes.Domain.Constants;
using Smart_Routes.Infrastructure.Identity;

namespace Smart_Routes.Application.FunctionalTests.Auth;

/// <summary>
/// R-13 against the real HTTP pipeline: the refresh token is also written to an httpOnly cookie,
/// the refresh endpoint accepts the cookie alone (rotating the token), the second factor can be
/// completed with a TOTP code, and login answers 429 when the rate limit is exhausted.
/// </summary>
public class AuthEndpointTests : TestBase
{
    private const string Password = "Testing1234!";

    // Base32 key of the demo authenticator; any TOTP app accepts it.
    private const string AuthenticatorKey = "JBSWY3DPEHPK3PXP";

    private ConfiguredFactory _factory = null!;

    [OneTimeSetUp]
    public void OneTimeSetUp() =>
        // High limit: these tests check the cookie and the second factor, not the limiter.
        _factory = new ConfiguredFactory(FunctionalTestSetup.ConnectionString, loginPermitLimit: 1000);

    [OneTimeTearDown]
    public async Task OneTimeTearDown() => await _factory.DisposeAsync();

    [Test]
    public async Task LoginSetsAnHttpOnlyRefreshCookie()
    {
        var email = await CreateUserAsync("cookie@local");

        using var client = CreateClient();
        using var response = await client.PostAsJsonAsync("/api/auth/login", new { email, password = Password });

        response.StatusCode.ShouldBe(HttpStatusCode.OK);

        var cookie = response.Headers.GetValues("Set-Cookie").ShouldHaveSingleItem();
        cookie.ShouldContain("refreshToken=");
        cookie.Contains("httponly", StringComparison.OrdinalIgnoreCase).ShouldBeTrue();
        cookie.Contains("path=/api/auth", StringComparison.OrdinalIgnoreCase).ShouldBeTrue();

        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        body.GetProperty("accessToken").GetString().ShouldNotBeNullOrEmpty();
        body.GetProperty("refreshToken").GetString().ShouldNotBeNullOrEmpty();
    }

    [Test]
    public async Task RefreshWorksWithTheCookieAloneAndRotatesTheToken()
    {
        var email = await CreateUserAsync("cookie-refresh@local");

        using var client = CreateClient();
        using var login = await client.PostAsJsonAsync("/api/auth/login", new { email, password = Password });
        var first = (await login.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("refreshToken").GetString();

        // No token in the body: the browser's httpOnly cookie is enough.
        using var refresh = await client.PostAsJsonAsync("/api/auth/refresh", new { });
        refresh.StatusCode.ShouldBe(HttpStatusCode.OK);

        var second = (await refresh.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("refreshToken").GetString();
        second.ShouldNotBe(first);

        // The rotated token cannot be used again.
        using var replay = await client.PostAsJsonAsync("/api/auth/refresh", new { refreshToken = first });
        replay.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }

    [Test]
    public async Task TwoFactorLoginNeedsTheAuthenticatorCode()
    {
        var email = await CreateUserAsync("twofactor@local", enableTwoFactor: true);

        using var client = CreateClient();
        using var login = await client.PostAsJsonAsync("/api/auth/login", new { email, password = Password });
        login.StatusCode.ShouldBe(HttpStatusCode.OK);

        var challenge = await login.Content.ReadFromJsonAsync<JsonElement>();
        challenge.GetProperty("requiresTwoFactor").GetBoolean().ShouldBeTrue();
        var challengeToken = challenge.GetProperty("challengeToken").GetString();

        using var verify = await client.PostAsJsonAsync(
            "/api/auth/2fa/verify",
            new { challengeToken, code = Totp(AuthenticatorKey) });

        verify.StatusCode.ShouldBe(HttpStatusCode.OK);
        var tokens = await verify.Content.ReadFromJsonAsync<JsonElement>();
        tokens.GetProperty("accessToken").GetString().ShouldNotBeNullOrEmpty();
    }

    [Test]
    public async Task LoginIsRateLimitedWith429()
    {
        await using var factory = new ConfiguredFactory(FunctionalTestSetup.ConnectionString, loginPermitLimit: 2);
        using var client = factory.CreateClient();

        for (var attempt = 0; attempt < 2; attempt++)
        {
            using var response = await client.PostAsJsonAsync("/api/auth/login", new { email = "nadie@local", password = "mala" });
            response.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        }

        using var limited = await client.PostAsJsonAsync("/api/auth/login", new { email = "nadie@local", password = "mala" });
        limited.StatusCode.ShouldBe(HttpStatusCode.TooManyRequests);
    }

    private HttpClient CreateClient() =>
        _factory.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = true });

    private static async Task<string> CreateUserAsync(string email, bool enableTwoFactor = false)
    {
        var id = await TestApp.RunAsUserAsync(email, Password, [Roles.OperationsSupervisor]);

        if (enableTwoFactor)
        {
            using var scope = FunctionalTestSetup.ScopeFactory.CreateScope();
            var users = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
            var user = await users.FindByIdAsync(id);

            // Same store API the authenticator provider reads.
            var store = scope.ServiceProvider.GetRequiredService<IUserStore<ApplicationUser>>();
            await ((IUserAuthenticatorKeyStore<ApplicationUser>)store)
                .SetAuthenticatorKeyAsync(user!, AuthenticatorKey, CancellationToken.None);
            await users.SetTwoFactorEnabledAsync(user!, true);

            // The key must be the one Identity uses; the code itself is checked by the endpoint.
            (await users.GetAuthenticatorKeyAsync(user!)).ShouldBe(AuthenticatorKey);
        }

        return email;
    }

    /// <summary>RFC 6238 TOTP code (30 s step, 6 digits, HMAC-SHA1) of the authenticator key.</summary>
    private static string Totp(string base32Key)
    {
        var key = Base32Decode(base32Key);
        var counter = BitConverter.GetBytes(DateTimeOffset.UtcNow.ToUnixTimeSeconds() / 30);
        if (BitConverter.IsLittleEndian)
        {
            Array.Reverse(counter);
        }

        using var hmac = new HMACSHA1(key);
        var hash = hmac.ComputeHash(counter);
        var offset = hash[^1] & 0x0F;
        var binary = ((hash[offset] & 0x7F) << 24)
                     | (hash[offset + 1] << 16)
                     | (hash[offset + 2] << 8)
                     | hash[offset + 3];

        return (binary % 1_000_000).ToString("D6");
    }

    private static byte[] Base32Decode(string input)
    {
        const string alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
        var bytes = new List<byte>();
        var bits = 0;
        var value = 0;

        foreach (var character in input.TrimEnd('=').ToUpperInvariant())
        {
            value = (value << 5) | alphabet.IndexOf(character);
            bits += 5;
            if (bits >= 8)
            {
                bytes.Add((byte)(value >> (bits - 8)));
                bits -= 8;
            }
        }

        return [.. bytes];
    }

    /// <summary>Factory with its own rate-limit configuration, so each test controls its limit.</summary>
    private sealed class ConfiguredFactory(string connectionString, int loginPermitLimit) : WebApiFactory(connectionString)
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            // The database is migrated and seeded once by the shared test host; these extra hosts
            // only need to serve HTTP requests (the initialiser only runs in Development).
            builder.UseEnvironment("Testing");
            builder.UseSetting("RateLimiting:LoginPermitLimit", loginPermitLimit.ToString());
            builder.UseSetting("RateLimiting:WindowSeconds", "300");
        }
    }
}
