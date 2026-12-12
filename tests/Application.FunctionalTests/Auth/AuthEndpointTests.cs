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
        using var response = await FirstLoginAsync(client, email);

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
        using var login = await FirstLoginAsync(client, email);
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
    public async Task NeverSignedInAccountAsksForACodeOnlyTheFirstTime()
    {
        // Como las cuentas que crea un administrador: verificadas pero nunca usadas.
        var email = await CreateUserAsync("primer-uso@local");

        using var client = CreateClient();

        // Primer inicio: la cuenta nunca se usó, así que pide código aunque no tenga segundo factor.
        using var login = await client.PostAsJsonAsync("/api/auth/login", new { email, password = Password });
        login.StatusCode.ShouldBe(HttpStatusCode.OK);

        var challenge = await login.Content.ReadFromJsonAsync<JsonElement>();
        challenge.GetProperty("requiresTwoFactor").GetBoolean().ShouldBeTrue();
        challenge.GetProperty("channel").GetString().ShouldBe("local");
        var challengeToken = challenge.GetProperty("challengeToken").GetString();
        var code = challenge.GetProperty("devCode").GetString();
        code.ShouldNotBeNullOrEmpty();

        using var verify = await client.PostAsJsonAsync("/api/auth/2fa/verify", new { challengeToken, code });
        verify.StatusCode.ShouldBe(HttpStatusCode.OK);

        // Ya se usó una vez: el siguiente inicio emite los tokens directamente.
        using var secondLogin = await client.PostAsJsonAsync("/api/auth/login", new { email, password = Password });
        secondLogin.StatusCode.ShouldBe(HttpStatusCode.OK);

        var tokens = await secondLogin.Content.ReadFromJsonAsync<JsonElement>();
        tokens.TryGetProperty("requiresTwoFactor", out _).ShouldBeFalse();
        tokens.GetProperty("accessToken").GetString().ShouldNotBeNullOrEmpty();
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
    public async Task RegistrationRequiresTheCodeBeforeLogin()
    {
        var email = $"registro-{Guid.NewGuid():N}@local";
        using var client = CreateClient();

        using var register = await client.PostAsJsonAsync(
            "/api/auth/register",
            new { name = "Nueva Persona", email, phoneNumber = "+52 55 1234 5678", password = Password });
        register.StatusCode.ShouldBe(HttpStatusCode.Created);

        var body = await register.Content.ReadFromJsonAsync<JsonElement>();
        body.GetProperty("requiresVerification").GetBoolean().ShouldBeTrue();
        body.GetProperty("verificationChannel").GetString().ShouldBe("local");
        body.GetProperty("email").GetString()!.ShouldContain("***");
        body.GetProperty("phoneNumber").GetString().ShouldEndWith("5678");
        var code = body.GetProperty("devCode").GetString();
        code.ShouldNotBeNullOrEmpty();

        // Sin verificar el teléfono el login se rechaza.
        using var blocked = await client.PostAsJsonAsync("/api/auth/login", new { email, password = Password });
        blocked.StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        // Un código incorrecto no activa la cuenta.
        using var wrong = await client.PostAsJsonAsync(
            "/api/auth/register/verify",
            new { email, code = "000000" });
        wrong.StatusCode.ShouldBe(HttpStatusCode.BadRequest);

        using var verify = await client.PostAsJsonAsync(
            "/api/auth/register/verify",
            new { email, code });
        verify.StatusCode.ShouldBe(HttpStatusCode.OK);

        // La cuenta nueva pide un código de un solo uso en cada inicio de sesión.
        using var login = await client.PostAsJsonAsync("/api/auth/login", new { email, password = Password });
        login.StatusCode.ShouldBe(HttpStatusCode.OK);

        var challenge = await login.Content.ReadFromJsonAsync<JsonElement>();
        challenge.GetProperty("requiresTwoFactor").GetBoolean().ShouldBeTrue();
        challenge.GetProperty("channel").GetString().ShouldBe("local");
        challenge.GetProperty("phoneNumber").GetString().ShouldEndWith("5678");
        var challengeToken = challenge.GetProperty("challengeToken").GetString();
        var loginCode = challenge.GetProperty("devCode").GetString();
        loginCode.ShouldNotBeNullOrEmpty();

        using var wrongCode = await client.PostAsJsonAsync(
            "/api/auth/2fa/verify",
            new { challengeToken, code = "000000" });
        wrongCode.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);

        using var verifyCode = await client.PostAsJsonAsync(
            "/api/auth/2fa/verify",
            new { challengeToken, code = loginCode });
        verifyCode.StatusCode.ShouldBe(HttpStatusCode.OK);
        var tokens = await verifyCode.Content.ReadFromJsonAsync<JsonElement>();
        tokens.GetProperty("accessToken").GetString().ShouldNotBeNullOrEmpty();

        // El código persistido es de un solo uso: repetirlo ya no vale.
        using var replay = await client.PostAsJsonAsync(
            "/api/auth/2fa/verify",
            new { challengeToken, code = loginCode });
        replay.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }

    [Test]
    public async Task PasswordResetAcceptsTheOneTimeSmsCode()
    {
        var email = await CreateUserWithPhoneAsync("reset-sms@local");
        const string newPassword = "NuevaClave123!";

        using var client = CreateClient();

        using var forgot = await client.PostAsJsonAsync("/api/auth/forgot", new { email });
        forgot.StatusCode.ShouldBe(HttpStatusCode.OK);
        var body = await forgot.Content.ReadFromJsonAsync<JsonElement>();
        body.GetProperty("sent").GetBoolean().ShouldBeTrue();
        body.GetProperty("token").GetString().ShouldNotBeNullOrEmpty();
        body.GetProperty("phoneNumber").GetString().ShouldEndWith("5678");
        var code = body.GetProperty("devCode").GetString();
        code.ShouldNotBeNullOrEmpty();

        using var wrong = await client.PostAsJsonAsync(
            "/api/auth/reset",
            new { email, code = "000000", newPassword });
        wrong.StatusCode.ShouldBe(HttpStatusCode.BadRequest);

        using var reset = await client.PostAsJsonAsync(
            "/api/auth/reset",
            new { email, code, newPassword });
        reset.StatusCode.ShouldBe(HttpStatusCode.NoContent);

        // El código queda consumido en la base de datos.
        using var replay = await client.PostAsJsonAsync(
            "/api/auth/reset",
            new { email, code, newPassword = "OtraClave123!" });
        replay.StatusCode.ShouldBe(HttpStatusCode.BadRequest);

        using var login = await client.PostAsJsonAsync("/api/auth/login", new { email, password = newPassword });
        login.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Test]
    public async Task RegistrationWorksWithoutPhoneAndUsesTheEmailChannel()
    {
        var email = $"solo-correo-{Guid.NewGuid():N}@local";
        using var client = CreateClient();

        using var register = await client.PostAsJsonAsync(
            "/api/auth/register",
            new { name = "Solo Correo", email, password = Password });
        register.StatusCode.ShouldBe(HttpStatusCode.Created);

        var body = await register.Content.ReadFromJsonAsync<JsonElement>();
        body.GetProperty("verificationChannel").GetString().ShouldBe("local");
        body.GetProperty("email").GetString()!.ShouldContain("***");
        body.GetProperty("phoneNumber").ValueKind.ShouldBe(JsonValueKind.Null);
        var code = body.GetProperty("devCode").GetString();
        code.ShouldNotBeNullOrEmpty();

        using var verify = await client.PostAsJsonAsync(
            "/api/auth/register/verify",
            new { email, code });
        verify.StatusCode.ShouldBe(HttpStatusCode.OK);

        // Sin teléfono, el login pide el código igualmente (por correo/local).
        using var login = await client.PostAsJsonAsync("/api/auth/login", new { email, password = Password });
        login.StatusCode.ShouldBe(HttpStatusCode.OK);

        var challenge = await login.Content.ReadFromJsonAsync<JsonElement>();
        challenge.GetProperty("requiresTwoFactor").GetBoolean().ShouldBeTrue();
        challenge.GetProperty("channel").GetString().ShouldBe("local");
        challenge.GetProperty("phoneNumber").ValueKind.ShouldBe(JsonValueKind.Null);
        challenge.GetProperty("email").GetString()!.ShouldContain("***");
    }

    [Test]
    public async Task RegistrationUsesTheEmailChannelWhenSmtpIsConfigured()
    {
        // SMTP apuntando a un puerto cerrado: el envío falla y se registra, pero el flujo sigue.
        await using var factory = new ConfiguredFactory(
            FunctionalTestSetup.ConnectionString,
            loginPermitLimit: 1000,
            settings: new Dictionary<string, string>
            {
                ["Email:Provider"] = "Smtp",
                ["Email:Host"] = "127.0.0.1",
                ["Email:Port"] = "1",
                ["Email:UserName"] = "no-reply@local",
                ["Email:Password"] = "test",
            });
        using var client = factory.CreateClient();

        using var register = await client.PostAsJsonAsync(
            "/api/auth/register",
            new { name = "Por Correo", email = $"correo-{Guid.NewGuid():N}@local", password = Password });
        register.StatusCode.ShouldBe(HttpStatusCode.Created);

        var body = await register.Content.ReadFromJsonAsync<JsonElement>();
        body.GetProperty("verificationChannel").GetString().ShouldBe("email");
        body.GetProperty("email").GetString()!.ShouldContain("***");
        // Con un proveedor real no se expone el código en la respuesta.
        body.GetProperty("devCode").ValueKind.ShouldBe(JsonValueKind.Null);
    }

    [Test]
    public async Task RegistrationRejectsAnInvalidPhoneNumber()
    {
        using var client = CreateClient();

        using var register = await client.PostAsJsonAsync(
            "/api/auth/register",
            new
            {
                name = "Nueva Persona",
                email = $"telefono-{Guid.NewGuid():N}@local",
                phoneNumber = "12345",
                password = Password
            });

        register.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Test]
    public async Task EmailAvailabilityReportsWhetherTheAddressIsTaken()
    {
        var email = await CreateUserAsync("available@local");

        using var client = CreateClient();

        using var free = await client.GetAsync("/api/auth/email-available?email=libre@local");
        free.StatusCode.ShouldBe(HttpStatusCode.OK);
        var freeBody = await free.Content.ReadFromJsonAsync<JsonElement>();
        freeBody.GetProperty("available").GetBoolean().ShouldBeTrue();

        using var taken = await client.GetAsync(
            $"/api/auth/email-available?email={Uri.EscapeDataString(email)}");
        taken.StatusCode.ShouldBe(HttpStatusCode.OK);
        var takenBody = await taken.Content.ReadFromJsonAsync<JsonElement>();
        takenBody.GetProperty("available").GetBoolean().ShouldBeFalse();

        using var invalid = await client.GetAsync("/api/auth/email-available?email=no-es-correo");
        invalid.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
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

    /// <summary>
    /// Primer inicio de sesión de una cuenta nunca usada: pide el código de un solo uso y lo
    /// canjea. Devuelve la respuesta final (la que trae los tokens y la cookie).
    /// </summary>
    private static async Task<HttpResponseMessage> FirstLoginAsync(
        HttpClient client,
        string email,
        string password = Password)
    {
        using var login = await client.PostAsJsonAsync("/api/auth/login", new { email, password });
        login.StatusCode.ShouldBe(HttpStatusCode.OK);

        var challenge = await login.Content.ReadFromJsonAsync<JsonElement>();
        challenge.GetProperty("requiresTwoFactor").GetBoolean().ShouldBeTrue();
        var challengeToken = challenge.GetProperty("challengeToken").GetString();
        var code = challenge.GetProperty("devCode").GetString();
        code.ShouldNotBeNullOrEmpty();

        return await client.PostAsJsonAsync("/api/auth/2fa/verify", new { challengeToken, code });
    }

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

    private static async Task<string> CreateUserWithPhoneAsync(string email)
    {
        await CreateUserAsync(email);

        using var scope = FunctionalTestSetup.ScopeFactory.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var user = await users.FindByEmailAsync(email);
        user!.PhoneNumber = "+52 55 0000 5678";
        user.EmailConfirmed = true;
        var result = await users.UpdateAsync(user);
        result.Succeeded.ShouldBeTrue();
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
    private sealed class ConfiguredFactory(
        string connectionString,
        int loginPermitLimit,
        IDictionary<string, string>? settings = null) : WebApiFactory(connectionString)
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            // The database is migrated and seeded once by the shared test host; these extra hosts
            // only need to serve HTTP requests (the initialiser only runs in Development).
            builder.UseEnvironment("Testing");
            builder.UseSetting("RateLimiting:LoginPermitLimit", loginPermitLimit.ToString());
            builder.UseSetting("RateLimiting:WindowSeconds", "300");

            foreach (var (key, value) in settings ?? new Dictionary<string, string>())
            {
                builder.UseSetting(key, value);
            }
        }
    }
}
