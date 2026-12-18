# Auditoría Clean Code / SOLID – Smart Routes

Fecha: 12/12/2026
Alcance: `Smart-Routes` (backend .NET + frontend React) y `Smart-Routes-docs`.

## 1. Limpieza de archivos

Todo lo eliminado es regenerable (build, tests o LaTeX) salvo lo indicado.

| Ubicación | Qué se borró | Tamaño |
| --- | --- | --- |
| `Smart-Routes/artifacts/` | Salida de `dotnet build` (bin/obj) | ~878 MB |
| `Smart-Routes/frontend/dist/` | Build de Vite | ~13 MB |
| `Smart-Routes/frontend/e2e-report/`, `test-results/` | Salida de Playwright/Vitest | ~20 MB |
| `Smart-Routes/frontend/node_modules/` | Dependencias (se reinstalan con `npm install`) | ~471 MB |
| `Smart-Routes/wget-log` | Log de descarga versionado por error | 265 B |
| `Smart-Routes/dotnet-install.sh` | Script vacío (0 bytes) duplicado de `frontend/` | 0 B |
| `Smart-Routes-docs/Presentacion_SmartRoutes.{aux,fdb_latexmk,fls,log,nav,out,snm,toc,vrb,xdv}` | Auxiliares de compilación LaTeX | ~2.5 MB |
| `Smart-Routes-docs/IS/`, `BD/` | Documentación HTML generada | ~436 MB |
| `.git/worktrees` de `pr72-fix`, `pr73-fix`, `pr90-salvage` | Worktrees viejos (las ramas conservan sus commits) | – |

Se conservaron a propósito: `frontend/.env.development`, `Tasks_Folder/*.md` (notas de trabajo versionadas), `Smart-Routes-docs/backup/` y los PDF/PPTX de las presentaciones.

## 2. Refactors aplicados

### Backend

- **`src/Web/Endpoints/Auth.cs` (745 líneas, 13 tipos) → 7 archivos parciales** con una responsabilidad cada uno:
  - `Auth.cs`: prefijo y mapeo de rutas.
  - `Auth.Login.cs`: login y segundo factor.
  - `Auth.Session.cs`: refresco, usuario actual, logout y emisión de tokens.
  - `Auth.Registration.cs`: alta y verificación de cuentas.
  - `Auth.Password.cs`: cambio y recuperación de contraseña.
  - `Auth.Delivery.cs`: envío del código y utilidades de teléfono/correo.
  - `Auth.Contracts.cs`: contratos de entrada y salida.

### Frontend

- **`DashboardWidgets.tsx` (902 líneas) → barril + `widgets/` por dominio** (`OrdersWidgets`, `RoutesWidgets`, `OperationsWidgets`, `ReportWidgets`, `ActivityWidgets`, `AlertsWidgets`, `SessionCard`, `widgetPrimitives`). Los imports existentes no cambian.
- **`PedidosPage.tsx` (637 líneas) → orquestador (~140)** + `features/orders/`: `OrderCreateForm`, `OrderClassifyPanel`, `OrdersToolbar`, `OrdersTable`, `OrdersPagination`, `PriorityBadge`, `orderLabels`.
- **`ProfilePage.tsx` (488 líneas) → orquestador (~60)** + `features/profile/`: `ProfileIdentityCard`, `ProfilePreferences`, `ProfilePersonalInfo`, `ProfileSecurity`, `ProfileNotifications`, `ProfilePrivacy`, `ProfileSession`, `useNotificationPrefs`, `profileStyles`.
- **`CentrosPage.tsx` (385 líneas) → orquestador (~110)** + `features/centers/`: `CenterForm`, `CentersList`, `ZonesPanel`.

### Verificación

- Backend: build de la solución OK; 267 pruebas unitarias y 17 funcionales de Auth en verde.
- Frontend: `tsc -b` sin errores, 166 pruebas en 36 archivos en verde y build de Vite OK.

## 3. Hallazgos pendientes (priorizados)

### P1 – Lógica de negocio en la capa Web

Los endpoints de `Auth` (y parte de `ManageRoles`/`DistributionCenters`) siguen mezclando HTTP con reglas de negocio: validación de credenciales, emisión de códigos, envío por canal, bloqueos de cuenta, etc. Según SRP/DIP deberían delegar en casos de uso de `Application` (`LoginCommand`, `RegisterCommand`…), dejando el endpoint como simple traductor HTTP.

Effort alto, riesgo medio (requiere mover `TokenService`, `VerificationCodeService`, `RefreshTokenStore`, etc. o abstraerlos con interfaces en `Application`). Lo correcto es hacerlo acompañado de las pruebas funcionales existentes.

### P2 – Archivos aún grandes

- `src/Web/Endpoints/AdminManagement/ManageRoles.cs`: 369 líneas, 9 tipos.
- `frontend/src/components/layout/AppShell.tsx`: 371 líneas.
- `frontend/src/pages/RutasPage.tsx`: 359 líneas.
- `frontend/src/pages/CriteriosPage.tsx`: 354 líneas.
- `frontend/src/pages/auth/ResetPasswordPage.tsx`: 321 líneas.

### P3 – Menores

- Varios archivos de `Infrastructure/Data/Configurations` declaran 4–9 tipos (`RouteConfiguration.cs`, `OrderConfiguration.cs`, `UserSubtypeConfigurations.cs`…). Separate-by-type es opcional; EF no lo exige.
- `frontend/dotnet-install.sh`: script duplicado que ningún workflow del CI usa.
- Advertencias NU1902/NU1903 de paquetes Identity con vulnerabilidades conocidas: actualizar los paquetes antes de la entrega.
- `frontend/Tasks_Folder/*.md`: notas de trabajo versionadas; cuando el proyecto cierre conviene moverlas a `docs/` o eliminarlas.
- Las migraciones de EF (`Data/Migrations/*.cs`) superan las 1,700 líneas, pero son código generado: no se deben editar a mano.

## 4. Convenciones propuestas

1. Un componente/tipo público por archivo; el archivo de página solo compone.
2. Barriles (`index`/`Feature.tsx`) solo para re-exportar, con exports nombrados.
3. Estados de carga/error/vacío dentro del componente que consume los datos.
4. Mutaciones y su estado de error junto al formulario que las dispara.
5. Nada de lógica de negocio en `Web/Endpoints`: casos de uso en `Application`.
