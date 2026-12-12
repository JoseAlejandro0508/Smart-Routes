namespace Smart_Routes.Web.AcceptanceTests.Pages;

public class LoginPage(IPage page) : BasePage(page)
{
    public override string PagePath => $"{BaseUrl}/login";

    public Task GotoHomeAsync() => Page.GotoAsync(BaseUrl);

    // The app detects the browser language, so selectors avoid translated text.
    public Task SetEmail(string email)
        => Page.Locator("input[type='email']").FillAsync(email);

    public Task SetPassword(string password)
        => Page.Locator("input[type='password']").FillAsync(password);

    public Task ClickLogin()
        => Page.Locator("form button[type='submit']").ClickAsync();

    public Task AssertLoggedIn()
        => Assertions.Expect(Page).ToHaveURLAsync($"{BaseUrl}/");

    public Task AssertRedirectedToLogin()
        => Assertions.Expect(Page).ToHaveURLAsync($"{BaseUrl}/login");

    public Task AssertErrorVisible()
        => Assertions.Expect(Page.Locator("[role='alert']").First).ToBeVisibleAsync();
}
