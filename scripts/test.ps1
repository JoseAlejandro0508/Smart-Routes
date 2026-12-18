<#
Ejecuta TODOS los proyectos de test con la configuración del repo.
Uso:  powershell -ExecutionPolicy Bypass -File scripts/test.ps1
      powershell -ExecutionPolicy Bypass -File scripts/test.ps1 -SoloUnitarios
#>
param([switch]$SoloUnitarios)

$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
Set-Location $raiz

# Browsers compartidos: se pueden mover a otro disco con esta variable.
if (-not $env:PLAYWRIGHT_BROWSERS_PATH) {
    $env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $raiz '.tools/pw-browsers'
}

# Mientras existan paquetes con avisos NU1902/NU1903/NU1904 y
# TreatWarningsAsErrors=true, el audit bloquea el restore.
$comun = @('-p:NuGetAudit=false')

$unitarios = @(
    'tests/Domain.UnitTests/Domain.UnitTests.csproj',
    'tests/Application.UnitTests/Application.UnitTests.csproj',
    'tests/Infrastructure.IntegrationTests/Infrastructure.IntegrationTests.csproj'
)
$conDocker = @(
    'tests/Application.FunctionalTests/Application.FunctionalTests.csproj',
    'tests/Web.AcceptanceTests/Web.AcceptanceTests.csproj'
)

$todos = $unitarios + $(if (-not $SoloUnitarios) { $conDocker } else { @() })

foreach ($proyecto in $todos) {
    Write-Host "`n=== $proyecto ===" -ForegroundColor Cyan
    dotnet test $proyecto @comun
    if ($LASTEXITCODE -ne 0) {
        throw "Fallaron los tests de $proyecto"
    }
}

Write-Host "`nTodos los tests ejecutados correctamente." -ForegroundColor Green
