# Smart_Routes

The project was generated using the [Clean.Architecture.Solution.Template](https://github.com/jasontaylordev/CleanArchitecture) version 10.8.0.

## Build

Run `dotnet build` to build the solution.

## Run

To run the application:

```bash
dotnet run --project .\src\AppHost
```

The Aspire dashboard will open automatically, showing the application URLs and logs.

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

## Testing (Smart Routes)

### Requisitos

- **SDK .NET 10.0.x** (fijado en `global.json`; la máquina se queda en `10.0.403`).
- **Docker Desktop** en marcha: el `AppHost` levanta SQL Server en contenedor y los tests funcionales/aceptación usan Aspire.
- **Navegador de Playwright**: `powershell -File tests/Web.AcceptanceTests/bin/Debug/net10.0/playwright.ps1 install chromium` (o `pwsh` si tienes PowerShell 7).
- Espacio libre: la descarga total ronda los 4 GB y la instalación ocupa 11–14 GB.

### Ejecutar

```powershell
powershell -ExecutionPolicy Bypass -File scripts/test.ps1               # todos los proyectos
powershell -ExecutionPolicy Bypass -File scripts/test.ps1 -SoloUnitarios  # sin Docker / sin navegador
dotnet tool restore                # instala dotnet-ef desde .config/dotnet-tools.json
```

Si los paquetes siguen con avisos `NU1902/NU1903/NU1904` y `TreatWarningsAsErrors=true`, el script ya pasa `-p:NuGetAudit=false`. La solución definitiva es actualizar las versiones vulnerables en `Directory.Packages.props`.

### Todo en el disco D

El instalador de Docker Desktop no permite elegir destino (per-user instala en `%LOCALAPPDATA%`), pero sí se pueden mover las piezas pesadas:

```powershell
setx NUGET_PACKAGES D:\SmartRoutes-tools\nuget
setx PLAYWRIGHT_BROWSERS_PATH D:\SmartRoutes-tools\pw-browsers
setx TMP D:\SmartRoutes-tools\tmp
setx TEMP D:\SmartRoutes-tools\tmp
```

Para mover el disco de Docker: `Settings > Resources > Advanced > Disk image location`. Para WSL2: `wsl --export <distro> D:\...\distro.tar` y `wsl --import <distro> D:\...\wsl <tar>`.

También está preparado un **devcontainer** (`mcr.microsoft.com/devcontainers/dotnet:10.0` + docker-in-docker) que instala las herramientas automáticamente al abrir el repo en VS Code.

## Help
To learn more about the template go to the [project website](https://cleanarchitecture.jasontaylor.dev). Here you can find additional guidance, request new features, report a bug, and discuss the template with other users.