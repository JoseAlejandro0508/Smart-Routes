# Smart_Routes

The project was generated using the [Clean.Architecture.Solution.Template](https://github.com/jasontaylordev/CleanArchitecture) version 10.8.0.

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

## Despliegue en Render (rama `PostGreeSQL`)

Render no ofrece SQL Server, así que esta rama usa **PostgreSQL** (Npgsql) y deja todo listo para desplegar:

- `Dockerfile`: compila el frontend (Vite) y el backend (.NET 10) en una sola imagen; el API sirve la SPA desde `wwwroot`.
- `render.yaml`: Blueprint con un servicio web Docker y una base PostgreSQL, ambos en plan free.
- `Database__MigrateOnStartup=true`: al arrancar aplica las migraciones y siembra los datos demo.

### Desde el dashboard

1. En [render.com](https://render.com): **New → Blueprint** y conecta el repo `JoseAlejandro0508/Smart-Routes` en la rama `PostGreeSQL`.
2. Render lee `render.yaml`, crea la base y el servicio, y lanza el primer deploy.
3. Abre la URL del servicio: `/` es la app y `/scalar` la referencia de la API.

### Desde el CLI

```bash
# Instalación (Linux/macOS)
curl -fsSL https://raw.githubusercontent.com/render-oss/cli/refs/heads/main/bin/install.sh | sh

# La API key se genera en Dashboard → Account Settings → API Keys
export RENDER_API_KEY=rnd_...
render workspace set

# Validar el blueprint
render blueprints validate render.yaml

# Base de datos (misma versión que se probó localmente)
render pg create --name smart-routes-db --plan free --region oregon --version 17 --confirm
render pg get smart-routes-db --include-sensitive-connection-info

# Servicio web Docker desde el repo
render services create --name smart-routes --type web_service \
  --repo https://github.com/JoseAlejandro0508/Smart-Routes --branch PostGreeSQL \
  --runtime docker --region oregon --plan free \
  --env-var ASPNETCORE_ENVIRONMENT=Production \
  --env-var Database__MigrateOnStartup=true \
  --env-var "ConnectionStrings__DefaultConnection=<cadena de la base>" \
  --env-var "Jwt__Key=<secreto largo>"
```

Con el servicio ya creado:

```bash
render services                        # lista los recursos y sus IDs
render deploys create <srv-id> --wait  # despliega y espera el resultado
render logs -r <srv-id> --tail         # logs en vivo
```

> Notas del plan free: el servicio web se duerme tras 15 minutos sin uso (el primer arranque tarda ~1 minuto) y la base PostgreSQL gratuita expira a los 30 días de creada. Para la entrega del proyecto alcanza; para uso continuo hay que pasar a un plan pago.

## Help
To learn more about the template go to the [project website](https://cleanarchitecture.jasontaylor.dev). Here you can find additional guidance, request new features, report a bug, and discuss the template with other users.