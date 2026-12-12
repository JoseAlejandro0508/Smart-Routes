 Smart Routes — Frontend

![React](https://img.shields.io/badge/React--DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-.-C?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite--CFF?logo=vite&logoColor=white)
![TanStack Query](https://img.shields.io/badge/TanStack_Query--FF?logo=reactquery&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS--BD?logo=tailwindcss&logoColor=white)

Frontend de Smart Routes: gestión de pedidos, generación y validación de rutas, operación de repartidores, reprogramaciones, administración de roles y reportes para una empresa de logística de última milla.

La aplicación consume el backend real de Smart Routes. El contrato de cada endpoint —m�todo, ruta, roles, payload, respuestas y errores— está documentado en [`docs/endpoints.md`](../docs/endpoints.md), que es la fuente de verdad. No hay datos simulados en ejecución.

> El backend vive en `src/Web` (.NET). Para levantar backend y frontend juntos se usa el AppHost de Aspire; consulta el [README raíz](../README.md).

---

 Índice

. [Características](-características)
. [Stack tecnológico](-stack-tecnológico)
. [Instalación y ejecución](-instalación-y-ejecución)
. [Configuración](-configuración)
. [Usuarios demo](-usuarios-demo)
. [Arquitectura de autenticación](-arquitectura-de-autenticación)
. [Estructura del proyecto](-estructura-del-proyecto)
. [Contrato de la API](-contrato-de-la-api)
. [Decisiones de seguridad](-decisiones-de-seguridad)
. [Estado del proyecto](-estado-del-proyecto)

  Características

| Módulo | Descripción |
|---|---|
| Registro | Alta de usuarios con medidor de fortaleza de contraseña y manejo del conflicto  como error de campo |
| Login | Validación con Zod, opción "recordarme", visibilidad de contraseña |
| FA | Verificación OTP de  dígitos (auto-avance, pegado, retroceso) y reenvío |
| Recuperación | Solicitud de restablecimiento y cambio de contraseña mediante token de un solo uso |
| Sesión | Tokens con rotación, renovación automática ante  sin interrumpir al usuario |
| Zona privada | Guardas de rutas (autenticado / invitado), perfil y cambio de contraseña |
| Operación | Banco de pedidos, rutas y reprogramaciones contra los endpoints reales |
| Repartidor | Rutas asignadas, registro de entregas e incidencias |
| Administración | Gestión de roles, centros, zonas y actores |
| Reportes | Seis reportes analíticos reales y reporte de entregas por centro |
| Resiliencia | Mensaje de estado offline, ErrorBoundary global y toasts |
| Tema | Modo claro/oscuro persistente (localStorage) con toggle en el topbar |
| Dashboard | KPIs operativos reales desde `/dashboard/summary` |

  Stack tecnológico

| Tecnología | Versión | Responsabilidad |
|---|---|---|
| React |  | Biblioteca de UI (React Compiler habilitado) |
| Vite |  | Empaquetador y servidor de desarrollo |
| TypeScript | . | Tipado estático estricto |
| TanStack Query |  | Gestión del estado del servidor (sesión en cache) |
| React Hook Form + Zod | — | Formularios no controlados con validación por schema |
| axios | — | Cliente HTTP con interceptores de autenticación |
| Tailwind CSS |  | Sistema de estilos |
| Vitest + Testing Library | — | Pruebas unitarias y de integración de pantallas |

 ⚙ Instalación y ejecución

Requisitos: Node.js .+ (o .+) y npm. El backend debe estar corriendo para que la aplicación cargue datos.

```bash
npm install
npm run dev
```

La aplicación se sirve en `http://localhost:`. En desarrollo, Vite proxea `/api` al backend según `vite.config.ts` (Aspire inyecta la URL).

 Pruebas y calidad

```bash
npm test         Vitest + Testing Library
npm run lint     oxlint
npm run build    TypeScript + build de producción
```

El flujo de integración continua de `.github/workflows/frontend-ci.yml` ejecuta estas tres comprobaciones en cada PR y en cada push a `develop`.

### E2E (Playwright)

La suite levanta un stack desechable (SQL Server temporal en Docker, la API y Vite) y corre contra una base nueva sembrada en cada ejecución:

```bash
npx playwright install chromium firefox   # solo la primera vez
npm run e2e                              # Chromium + Firefox
npm run e2e -- e2e/business.e2e.ts -g 'ruta'
```

Cubre la matriz rol × sección con los cuatro usuarios demo (incluido el 2FA de Sofía), responsive a 390/768/1440 px, drawer y menú de usuario en móvil, mapa, y los flujos de negocio: pedido, generación de ruta, aprobación/rechazo, entrega, incidencia, reportes con exportación PDF, reprogramación y administración de roles/centros. Las capturas por rol se generan en `e2e-report/captures`. Si ya hay un SQL Server escuchando en `E2E_DB_PORT`, `E2E_SKIP_DOCKER=1` lo reutiliza (así corre el job de CI `.github/workflows/e2e.yml`). En Development el límite de intentos de login se relaja en `appsettings.Development.json` para que la suite no choque con el 429.

  Configuración

Usa `.env.example` como plantilla (git lo ignora — cópialo a `.env.development`):

```env
 URL base de la API. En desarrollo Vite la proxea según vite.config.ts.
VITE_API_URL=/api
```

Si `VITE_API_URL` apunta a una URL absoluta, el frontend llama directamente a ese servidor. Los cambios de entorno requieren reiniciar el servidor de desarrollo.

  Usuarios demo

El backend crea usuarios de demostración al arrancar en Development. La lista completa, roles y datos seed están en [`docs/endpoints.md` §](../docs/endpoints.md-usuarios-y-datos-demo).

- `carlos@demo.dev` — `Administrator`
- `ana@demo.dev` — `LogisticsCoordinator`
- `sofia@demo.dev` — `OperationsSupervisor`
- `marco@demo.dev` — `DeliveryPerson`

Contraseña común: `Password!`.

> Limitaciones actuales: `sofia@demo.dev` tiene 2FA habilitado para la demo (clave `JBSWY3DPEHPK3PXP`); el resto de usuarios demo entra sin segundo factor. El refresh token viaja en una cookie `httpOnly` (el access token es lo único que se guarda en `localStorage`). El token de recuperación de contraseña se escribe en el log del servidor, no en la consola del navegador.

  Arquitectura de autenticación

 Flujo de inicio de sesión (con y sin FA)

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant LP as LoginPage
    participant API as API (backend)
    participant Q as Cache de TanStack Query
    participant D as Dashboard

    U->>LP: credenciales
    LP->>API: POST /auth/login
    alt FA habilitado
        API-->>LP: requiresTwoFactor + challengeToken
        LP->>U: redirección a /two-factor
        U->>LP: código de  dígitos
        LP->>API: POST /auth/fa/verify
        API-->>LP: accessToken + refreshToken
    else sin FA
        API-->>LP: accessToken + refreshToken
    end
    LP->>Q: sesión persistida en ['auth','me']
    LP->>D: redirección a /
    D->>API: GET /auth/me (Authorization: Bearer)
    API-->>D: { id, name, email, role }
```

 Renovación automática de sesión

```mermaid
sequenceDiagram
    autonumber
    participant App as Aplicación
    participant Int as Interceptor de axios
    participant API as API (backend)

    App->>API: petición con access token expirado
    API-->>Int:  Unauthorized
    Int->>API: POST /auth/refresh (refreshToken)
    API-->>Int: tokens nuevos (rotación: el token anterior se revoca)
    Int->>API: reenvío de la petición original con el token nuevo
    API-->>App:  OK (transparente para el usuario)

    Note over Int: Si N peticiones fallan simultáneamente, se ejecuta<br/>una única renovación: las peticiones comparten la<br/>misma promesa, lo que elimina la condición de carrera.
```

 Recuperación de contraseña

```mermaid
sequenceDiagram
    actor U as Usuario
    participant FP as ForgotPasswordPage
    participant RP as ResetPasswordPage
    participant API as API (backend)

    U->>FP: correo electrónico
    FP->>API: POST /auth/forgot
    API-->>U:  con mensaje gen�rico (token en el log del servidor)
    U->>RP: /reset-password?token=...
    U->>RP: nueva contraseña
    RP->>API: POST /auth/reset
    API-->>RP:  OK — token consumido y sesiones revocadas
    RP->>U: redirección al login con confirmación
```

  Estructura del proyecto

```
src/
├── api/
│   ├── http.ts             Instancia axios, interceptores (Bearer, renovación
│   │                         con promesa compartida, evento session-expired)
│   ├── auth.api.ts         Contrato tipado: una función por endpoint
│   └── .api.ts            Pedidos, rutas, paradas, centros, reportes, etc.
├── features/auth/
│   ├── AuthProvider.tsx    Sesión como singleton: consulta /me, escucha
│   │                         auth:session-expired, expone useAuth()
│   └── schemas.ts          Schemas Zod de todos los formularios y sus tipos
├── components/
│   ├── ErrorBoundary.tsx   Contención global de errores de render
│   ├── RouteMap.tsx        Mapa Leaflet del recorrido de una ruta
│   └── ui/                 Componentes reutilizables (TextField, Toast, tablas…)
├── pages/
│   ├── auth/               Login, Register, TwoFactor, Forgot, Reset, Layout
│   ├── DashboardPage.tsx   Zona privada (protegida por RequireAuth)
│   ├── ProfilePage.tsx     Perfil de usuario y cambio de contraseña
│   └── ...                 Pedidos, rutas, paradas, centros, reportes, admin
├── routes/guards.tsx       RequireAuth / RequireGuest / RequireRole
└── test/
    ├── handlers/           Respuestas HTTP fieles al contrato para las pruebas
    └── server.ts           Servidor de pruebas compartido
```

  Contrato de la API

La referencia completa está en [`docs/endpoints.md`](../docs/endpoints.md). El cliente tipado de cada módulo vive en `src/api/.api.ts`.

Estado resumido de la integración:

| Módulo | Estado | Observación |
|---|---|---|
| Auth | Implementado | Refresh y FA con limitaciones conocidas |
| Pedidos | Parcial | El backend devuelve array + cabeceras de paginación |
| Paradas | Parcial | Crear y editar devuelven `` |
| Rutas | Parcial | Falta `reviewState` en `RouteDto`; revisión usa `balanceCritertiaId` |
| Criterios | Implementado | — |
| Centros y zonas | Parcial | Lectura restringida a administradores |
| Entregas | Implementado | Revisar alcance del reporte por centro |
| Reprogramaciones | Parcial | Nombre del coordinador es un placeholder |
| Dashboard | Implementado | `GET /api/dashboard/summary` |
| Reportes | Implementado | `GET /api/reports/{reportId}` (seis reportes) y `GET /api/delivery/reports/by-center` |
| Clasificación | Implementado en backend | `PATCH /api/Orders/{id}/classification`; la UI aún no expone la acción |

Los pendientes de backend y las decisiones abiertas están en [`Tasks_Folder/tasklist.md`](Tasks_Folder/tasklist.md).

  Decisiones de seguridad

- Prevención de enumeración de usuarios: el login responde con un mensaje id�ntico ante correo inexistente o contraseña incorrecta; `forgot` responde siempre  con mensaje gen�rico.
- Tokens de un solo uso: el `challengeToken` de FA se consume al verificarse; el refresh token rota en cada renovación (el anterior se revoca).
- Restablecimiento seguro: el token de recuperación se consume en su primer uso y revoca todas las sesiones activas; el cambio de contraseña aplica la misma política de revocación.
- Renovación sin condiciones de carrera: ante N respuestas  simultáneas, todas las peticiones comparten una única promesa de renovación (patrón `refreshPromise ??=`).
- Reintento acotado: el interceptor reintenta la petición original una sola vez tras renovar; login, FA y refresh quedan excluidos del ciclo para evitar bucles infinitos.
- Validación en dos capas: schemas Zod en el cliente (retroalimentación inmediata) y validación en el servidor.
- Mensajería de red fiel: la ausencia de respuesta (sin conexión o servidor no disponible) se comunica con un mensaje específico, distinto de los errores xx.
- Contención de fallos de render: un ErrorBoundary global captura errores de renderizado y presenta una pantalla de recuperación.

> Riesgos pendientes: el frontend sigue guardando el refresh token en `localStorage` (el backend ya soporta la cookie `httpOnly`) y no hay bloqueo de cuenta por fuerza bruta. CORS quedó restringido a los orígenes configurados. Ver hallazgos R-13 y R-14 en [`docs/endpoints.md`](../docs/endpoints.md#16-hallazgos-de-integración).

  Decisión temporal de frontend: el backend ya emite la cookie `httpOnly`; queda adoptarla con `withCredentials` y dejar de guardar el token en `localStorage`; mientras tanto se mantiene el riesgo ante XSS y no se considera el estado final de seguridad.

  Estado del proyecto

| Estado | Elemento |
|---|---|
|  Completado | Registro, login, 2FA (verificación y reenvío) |
|  Completado | Recuperación y restablecimiento de contraseña |
|  Completado | Cambio de contraseña desde el perfil |
|  Completado | Gestión de sesión (refresh automático, logout, guardas de ruta) |
|  Completado | 404 propia, ErrorBoundary, toasts, estado offline |
|  Completado | AppShell responsive, navegación por rol |
|  Completado | Pedidos, rutas, paradas, centros, entregas y reprogramaciones |
|  Completado | Administración de roles y reporte de entregas por centro |
|  Completado | Pruebas de schemas, guardas, formularios, contratos y renovación de tokens |
|  Completado | Dashboard y reportes conectados al backend real |
|  Pendiente | Estado real de revisión de rutas (`reviewState`) |
|  Completado | Modo oscuro y transiciones (persistido en localStorage) |
|  Pendiente | Auditoría Lighthouse |
|  Pendiente | Prueba end-to-end con Playwright |

La hoja de ruta detallada está en [`Tasks_Folder/tasklist.md`](Tasks_Folder/tasklist.md).
