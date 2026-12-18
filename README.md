# Smart_Routes

The project was generated using the [Clean.Architecture.Solution.Template](https://github.com/jasontaylordev/CleanArchitecture) version 10.8.0.

## Online deployment and test accounts

The deployed application is available at <https://smart-routes-8nik.onrender.com>. Both database
seeders run on startup in every environment, so the online instance already contains the demo
accounts listed below and a reviewer can sign in directly without registering.

| Email | Password | Role | Second factor |
|---|---|---|---|
| `carlos@demo.dev` | `Password123!` | Administrador | None |
| `ana@demo.dev` | `Password123!` | Coordinador Logístico | None |
| `sofia@demo.dev` | `Password123!` | Supervisor de Operaciones | TOTP, authenticator key `JBSWY3DPEHPK3PXP` |
| `marco@demo.dev` | `Password123!` | Repartidor | None |
| `pedro@demo.dev` | `Password123!` | Coordinador Logístico | None |
| `raul@demo.dev` | `Password123!` | Supervisor de Operaciones | None |
| `laura@demo.dev` | `Password123!` | Repartidor | None |
| `diego@demo.dev` | `Password123!` | Repartidor | None |
| `elena@demo.dev` | `Password123!` | Repartidor | None |
| `admin@smartroutes.dev` | `Admin123!` | Administrador | One-time SMS code (phone `+52 55 0000 0001`) |

Sign-in behavior of the demo accounts:

- The nine `@demo.dev` accounts are pre-verified and sign in with email and password only. The
  exception is `sofia@demo.dev`, which additionally asks for a TOTP code that any authenticator
  app generates from the key above.
- `admin@smartroutes.dev` asks for a one-time code after the password. When no SMTP or Twilio
  credentials are configured, the delivery provider falls back to log mode and the code is
  shown on the verification screen, so the account remains usable by reviewers.

## Build

Run `dotnet build` to build the solution.

## Run

To run the application:

```bash
dotnet run --project .\src\AppHost --launch-profile http
```

The Aspire dashboard will open automatically, showing the application URLs and logs. In run mode the
AppHost starts SQL Server, Redis, the API and the Vite dev server; the app is served at
<http://localhost:5173>. Always use the `http` profile locally: the `https` profile does not expose the
API port that the Vite proxy expects.

The registration asks for an email and an optional phone number, and sends a 6-digit verification
code. The channel is chosen automatically: **email (SMTP)** if configured, otherwise **SMS (Twilio)**,
otherwise the **local mode**. Locally nothing is sent or paid: the code is written to the backend log
and shown on the verification page (`Email:Provider=Log` and `Sms:Provider=Log`, the defaults).

To deliver the code by email with Gmail, create an [app password](https://myaccount.google.com/apppasswords)
(2-Step Verification is required; the normal account password does not work) and set:

```bash
dotnet user-secrets set "Email:Provider" "Smtp" --project src/Web
dotnet user-secrets set "Email:UserName" "you@gmail.com" --project src/Web
dotnet user-secrets set "Email:Password" "the-16-char-app-password" --project src/Web
# Optional: a different visible sender
dotnet user-secrets set "Email:FromAddress" "you@gmail.com" --project src/Web
```

Any SMTP server works (`Email:Host`, `Email:Port`, `Email:UseStartTls`). To send real SMS with
Twilio instead, configure the `Sms` section:

```bash
dotnet user-secrets set "Sms:Provider" "Twilio" --project src/Web
dotnet user-secrets set "Sms:AccountSid" "AC..." --project src/Web
dotnet user-secrets set "Sms:AuthToken" "..." --project src/Web
dotnet user-secrets set "Sms:From" "+15551234567" --project src/Web
```

The demo users (`carlos@demo.dev`, `ana@demo.dev`, `sofia@demo.dev`, `marco@demo.dev`, password
`Password123!`) are already verified, so they can sign in without a code. `sofia@demo.dev` additionally
has an authenticator (`JBSWY3DPEHPK3PXP`).

The real administrator is `admin@smartroutes.dev` / `Admin123!` (phone `+52 55 0000 0001`). Accounts
created from the registration form and this administrator receive a one-time code **on every login**,
after the password. An account that has **never signed in** (for example one created from the
administration panel) also receives a code on its first login; once it has been used, only the
configured second factor applies. In local mode the code appears in the backend log and on screen, so nothing is sent
or charged. The code is stored in the database, expires in 10 minutes, allows 5 attempts and is consumed
on the first successful use, so it survives an API restart but cannot be replayed. The session itself is
kept across reloads and browser restarts (access token + httpOnly refresh cookie).

Password recovery keeps the classic link and also sends a 6-digit code. `/forgot-password` shows both
options; with the code you enter it together with the new password, and the link still works at
`/reset-password?token=...`. If the code does not arrive, both the confirmation screen and the reset
screen let you resend a new code (60-second cooldown); the previous code is invalidated.

To see the registered emails, phones, verification state and roles, sign in as an administrator and open
**Administración → Usuarios y roles** (`/admin`). The list is backed by
`GET /api/admin/manage-roles/users`.

If the AppHost fails with `address already in use`, a previous instance is still running. Stop it and
start a single instance again:

```bash
pkill -f 'Smart_Routes.AppHost'
pkill -f 'tools/dcp'
dotnet run --project .\src\AppHost --launch-profile http
```

## Code Styles & Formatting

The template includes [EditorConfig](https://editorconfig.org/) support to help maintain consistent coding styles for multiple developers working on the same project across various editors and IDEs. The **.editorconfig** file defines the coding styles applicable to this solution.

## Code Scaffolding

The template includes support to scaffold new commands and queries.

Start in the `.\src\Application\` folder.

Create a new command:

```
dotnet new ca-usecase --name CreateTodoList --feature-name TodoLists --usecase-type command --return-type int
```

Create a new query:

```
dotnet new ca-usecase -n GetTodos -fn TodoLists -ut query -rt TodosVm
```

If you encounter the error *"No templates or subcommands found matching: 'ca-usecase'."*, install the template and try again:

```bash
dotnet new install Clean.Architecture.Solution.Template::10.8.0
```

## Test

The solution contains unit, integration, and functional tests.

To run the tests:
```bash
dotnet test
```

### Requisitos

- **SDK .NET 10.0.x** (ver `global.json`).
- **Docker** en marcha: el `AppHost` levanta SQL Server en contenedor y los tests funcionales/aceptación usan Aspire.
- **Navegador de Playwright**: `pwsh tests/Web.AcceptanceTests/bin/Debug/net10.0/playwright.ps1 install chromium` (en Windows, `powershell` en lugar de `pwsh`).

### Ejecutar por proyectos

```powershell
pwsh scripts/test.ps1               # todos los proyectos
pwsh scripts/test.ps1 -SoloUnitarios  # sin Docker / sin navegador
dotnet tool restore                # instala dotnet-ef desde .config/dotnet-tools.json
```

Si los paquetes siguen con avisos `NU1902/NU1903/NU1904` y `TreatWarningsAsErrors=true`, el script ya pasa `-p:NuGetAudit=false`. La solución definitiva es actualizar las versiones vulnerables en `Directory.Packages.props`.

### Mover cachés a otro disco (opcional)

```powershell
setx NUGET_PACKAGES D:\SmartRoutes-tools\nuget
setx PLAYWRIGHT_BROWSERS_PATH D:\SmartRoutes-tools\pw-browsers
setx TMP D:\SmartRoutes-tools\tmp
setx TEMP D:\SmartRoutes-tools\tmp
```

También está preparado un **devcontainer** (`mcr.microsoft.com/devcontainers/dotnet:10.0` + docker-in-docker) que instala las herramientas automáticamente al abrir el repo en VS Code.

## Help
To learn more about the template go to the [project website](https://cleanarchitecture.jasontaylor.dev). Here you can find additional guidance, request new features, report a bug, and discuss the template with other users.