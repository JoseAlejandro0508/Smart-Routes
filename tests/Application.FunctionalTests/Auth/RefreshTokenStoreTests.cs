using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Smart_Routes.Infrastructure.Data;
using Smart_Routes.Web.Auth;

namespace Smart_Routes.Application.FunctionalTests.Auth;

/// <summary>
/// R-13: refresh tokens are persisted in SQL Server (not in a process dictionary), stored hashed,
/// rotated on every use and revocable. Each helper call resolves the store from a new scope, so the
/// tests always talk to a different store instance, which only works because the state is in the DB.
/// </summary>
public class RefreshTokenStoreTests : TestBase
{
    private const string Password = "Testing1234!";

    private string _userId = null!;

    [SetUp]
    public async Task CreateUserAsync() => _userId = await TestApp.RunAsUserAsync("refresh@local", Password, []);

    [Test]
    public async Task TokensArePersistedHashedAndRedeemableFromAnotherScope()
    {
        var token = await WithStoreAsync(store => store.CreateAsync(_userId, TimeSpan.FromDays(1)));

        await WithContextAsync(async context =>
        {
            var stored = await context.RefreshTokens.SingleAsync(row => row.UserId == _userId);
            stored.TokenHash.Length.ShouldBe(64);
            stored.TokenHash.ShouldNotContain(token);
            stored.RevokedAt.ShouldBeNull();
        });

        (await WithStoreAsync(store => store.RedeemAsync(token))).ShouldBe(_userId);
    }

    [Test]
    public async Task ARedeemedTokenCannotBeReusedAndRevokesTheOtherSessions()
    {
        var first = await WithStoreAsync(store => store.CreateAsync(_userId, TimeSpan.FromDays(1)));
        var second = await WithStoreAsync(store => store.CreateAsync(_userId, TimeSpan.FromDays(1)));

        (await WithStoreAsync(store => store.RedeemAsync(first))).ShouldBe(_userId);

        // Replaying the rotated token is treated as a stolen token: every session is revoked.
        (await WithStoreAsync(store => store.RedeemAsync(first))).ShouldBeNull();
        (await WithStoreAsync(store => store.RedeemAsync(second))).ShouldBeNull();
    }

    [Test]
    public async Task ExpiredTokensAreRejected()
    {
        var token = await WithStoreAsync(store => store.CreateAsync(_userId, TimeSpan.FromDays(1)));

        await WithContextAsync(async context =>
        {
            var stored = await context.RefreshTokens.SingleAsync(row => row.UserId == _userId);
            stored.ExpiresAt = DateTimeOffset.UtcNow.AddMinutes(-1);
            await context.SaveChangesAsync();
        });

        (await WithStoreAsync(store => store.RedeemAsync(token))).ShouldBeNull();
    }

    [Test]
    public async Task RevokeAllInvalidatesEveryTokenOfTheUser()
    {
        var first = await WithStoreAsync(store => store.CreateAsync(_userId, TimeSpan.FromDays(1)));
        var second = await WithStoreAsync(store => store.CreateAsync(_userId, TimeSpan.FromDays(1)));

        await WithStoreAsync(store => store.RevokeAllAsync(_userId));

        (await WithStoreAsync(store => store.RedeemAsync(first))).ShouldBeNull();
        (await WithStoreAsync(store => store.RedeemAsync(second))).ShouldBeNull();
    }

    private static async Task<T> WithStoreAsync<T>(Func<RefreshTokenStore, Task<T>> action)
    {
        using var scope = FunctionalTestSetup.ScopeFactory.CreateScope();
        return await action(scope.ServiceProvider.GetRequiredService<RefreshTokenStore>());
    }

    private static async Task WithStoreAsync(Func<RefreshTokenStore, Task> action)
    {
        using var scope = FunctionalTestSetup.ScopeFactory.CreateScope();
        await action(scope.ServiceProvider.GetRequiredService<RefreshTokenStore>());
    }

    private static async Task WithContextAsync(Func<ApplicationDbContext, Task> action)
    {
        using var scope = FunctionalTestSetup.ScopeFactory.CreateScope();
        await action(scope.ServiceProvider.GetRequiredService<ApplicationDbContext>());
    }
}
