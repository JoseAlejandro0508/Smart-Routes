namespace Smart_Routes.Web.AcceptanceTests.StepDefinitions;

[Binding]
public sealed class LoginStepDefinitions(LoginPage loginPage)
{
    [BeforeScenario("Login")]
    public static async Task BeforeLoginScenario(IObjectContainer container)
    {
        var context = await PlaywrightSetup.Browser.NewContextAsync();
        var page = await context.NewPageAsync();
        container.RegisterInstanceAs(context);
        container.RegisterInstanceAs(new LoginPage(page));
    }

    [AfterScenario("Login")]
    public static async Task AfterLoginScenario(IObjectContainer container)
    {
        var context = container.Resolve<IBrowserContext>();
        await context.DisposeAsync();
    }

    [Given("a logged out user")]
    public Task GivenALoggedOutUser() => loginPage.GotoAsync();

    [When("the user visits the home page")]
    public Task WhenTheUserVisitsTheHomePage() => loginPage.GotoHomeAsync();

    [When("the user logs in with valid credentials")]
    public async Task TheUserLogsInWithValidCredentials()
    {
        // Seeded by ApplicationDbContextInitialiser (see frontend README).
        await loginPage.SetEmail("ana@demo.dev");
        await loginPage.SetPassword("Password123!");
        await loginPage.ClickLogin();
    }

    [Then("they log in successfully")]
    public Task TheyLogInSuccessfully() => loginPage.AssertLoggedIn();

    [Then("they are redirected to the login page")]
    public Task TheyAreRedirectedToTheLoginPage() => loginPage.AssertRedirectedToLogin();

    [When("the user logs in with invalid credentials")]
    public async Task TheUserLogsInWithInvalidCredentials()
    {
        await loginPage.SetEmail("hacker@demo.dev");
        await loginPage.SetPassword("l337hax!");
        await loginPage.ClickLogin();
    }

    [Then("an error is displayed")]
    public Task AnErrorIsDisplayed() => loginPage.AssertErrorVisible();
}
