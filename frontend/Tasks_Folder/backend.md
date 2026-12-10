# Backend pendiente — Smart Routes

**Proyecto:** Smart Routes  
**Ubicación:** `backend.md` (raíz del repositorio)  
**Fecha:** 02/12/2026  
**Objetivo:** documentar qué capacidades faltan en el backend para que el frontend pueda terminar sus tareas pendientes.  
**Documento relacionado:** `docs/endpoints.md` (contrato verificado), `frontend/Tasks_Folder/tasklist.md`, `frontend/Tasks_Folder/PLAN_TERMINACION.md`.

---

## 1. Resumen ejecutivo

El backend expone **56 endpoints de producto** implementados. Faltan **tres capacidades completas** que el frontend ya consume o necesita, además de varias brechas de contrato y permisos que bloquean tareas del frontend:

| ID | Capacidad | Estado | Bloquea tareas frontend |
|----|-----------|--------|-------------------------|
| DASH-01 | `GET /api/dashboard/summary` | **No existe** | Tarea 5 (dashboard/reportes) |
| REP-01 | `GET /api/reports/{reportId}` | **No existe** | Tarea 5 (reportes), E2E (tarea 28) |
| ORD-04 | Clasificación / cambio de estado de pedido | **No existe** | Tarea 21 (botón "Clasificar") |

Además, existen brechas de contrato y permisos que impiden completar varias tareas del frontend sin cambios en el backend:

| ID | Brecha | Severidad | Tareas frontend afectadas |
|----|--------|-----------|---------------------------|
| R-02 | Coordinador no puede leer centros/zonas | Alta | 11, 12 |
| R-03 | `RouteDto` no incluye estado de revisión (`reviewState`/`latestReview`) | Alta | 9 |
| R-05 | Revisión usa `balanceCritertiaId` (errata); frontend envía `newBalanceCriterionId` | Alta | 10 |
| R-07 | Crear centro no acepta `coveredZoneIds` ni devuelve ID | Media | 17 |
| R-08 | ~~Filtro `supervisorId` ignorado por bug~~ **Resuelto (2026-12-09)** | Media | — |
| R-09 | Reporte por centro sin alcance por coordinador; `totalStops` cuenta pedidos | Media | 5 |
| R-10 | `resolverCoordinatorName` es placeholder `"Coordinador"`; `InProgress` no se asigna | Media | 18 |
| R-11 | ~~Repartidores sin `distributionCenterIds` en la lista~~ **Resuelto (2026-12-09)** | Media | — |
| R-13 | Refresh en memoria, sin cookie `httpOnly`, sin `429` | Media | 25 |
| R-18 | Navegación muestra acciones que terminan en `403` | Baja | 12 |

---

## 2. Capacidades no implementadas (detalle)

### 2.1 Dashboard — DASH-01

**Endpoint esperado:** `GET /api/dashboard/summary`  
**Rol:** todos los autenticados (o al menos coordinador/admin)  
**Forma esperada por el frontend** (`frontend/src/api/dashboard.api.ts`):

```json
{
  "totalOrders": 0,
  "activeRoutes": 0,
  "pendingDeliveries": 0,
  "completedDeliveries": 0,
  "generatedAt": "2026-11-25T15:30:00-05:00"
}
```

**Estado:** no existe en `src/Web/Endpoints`.  
**Impacto:** la tarea 5 del frontend muestra "Pendiente de backend" mediante flags en `src/api/capabilities.ts` (`dashboardSummary: false`).  
**Acción:** implementar el endpoint o mantener el estado "Pendiente de backend" sin inventar datos.

### 2.2 Reportes — REP-01

**Endpoint esperado:** `GET /api/reports/{reportId}`  
**Rol:** coordinador / supervisor / administrador  
**Identificadores esperados por el frontend** (`frontend/src/api/reports.api.ts`):

- `generated-routes`
- `managed-orders`
- `validated-routes`
- `delivery-performance`
- `center-comparison`
- `priority-correlation`

**Forma esperada:**

```json
{
  "id": "generated-routes",
  "title": "...",
  "description": "...",
  "columns": ["..."],
  "rows": [ { "col": "valor" } ]
}
```

**Estado:** no existe. El único reporte real es `DEL-03` (`GET /api/delivery/reports/by-center`), que no cubre los seis reportes del frontend.  
**Impacto:** tarea 5 (reportes) y E2E de reportes (tarea 28).  
**Acción:** implementar `GET /api/reports/{reportId}` con los seis reportes, o documentar que no están en alcance y eliminar el botón/interfaz correspondiente.

### 2.3 Clasificación de pedidos — ORD-04

**Endpoint esperado:** cambio de `OrderStatus` / clasificación de prioridad de un pedido.  
**Rol:** coordinador  
**Forma esperada:** sin contrato definido aún.  
**Estado:** no existe. El frontend tiene un botón "Clasificar" deshabilitado en `PedidosPage`.  
**Impacto:** tarea 21 ("Decidir qué hacer con 'Clasificar'").  
**Acción:** decidir si está en alcance. Si sí, implementar con contrato explícito. Si no, eliminar el botón del frontend.

---

## 3. Brechas de contrato (detalle)

### 3.1 R-02 — Coordinador no puede leer centros/zonas

**Endpoints afectados:**
- `GET /api/admin/distribution-center/get-all` (solo `Administrator`)
- `GET /api/admin/zones/get-all` (solo `Administrator`)

**Problema:** el coordinador necesita leer centros y zonas para generar rutas y filtrar pedidos, pero esos endpoints están restringidos a `Administrator`.  
**Tareas frontend afectadas:** 11 (catálogo de centros y zonas), 12 (permisos y navegación).  
**Acción:** ampliar los permisos de lectura a `LogisticsCoordinator` (y `OperationsSupervisor` si corresponde), o crear endpoints de catálogo de lectura para el coordinador.

### 3.2 R-03 — `RouteDto` no incluye estado de revisión

**Archivo:** `src/Application/Routes/Queries/GetRouteByFilter/RouteDto.cs`  
**Campos actuales de `RouteDto`:** `id`, `scheduledDate`, `generatorCoordinatorId`, `distributionCenterId`, `deliveryPersonId`, `balanceCriterionId`, `ordersOrdered`, `balanceCriterion`, `created`.  
**Faltante:** `reviewState` o `latestReview` (decisión de la última revisión: `Pending` / `Approved` / `Rejected`).  
**Tareas frontend afectadas:** 9 (mostrar el estado real de las rutas).  
**Acción:** añadir `reviewState` / `latestReview` a `RouteDto` y poblarlo desde la tabla `Review`.

### 3.3 R-05 — `balanceCritertiaId` vs `newBalanceCriterionId`

**Archivo:** `src/Web/Endpoints/Routes.cs` (comando `AddReview`)  
**Problema:** el cuerpo de la revisión usa el campo `balanceCritertiaId` (con errata de escritura), mientras el frontend envía `newBalanceCriterionId`.  
**Cuerpo actual aceptado:**

```json
{
  "routeId": 10,
  "decision": "Rejected",
  "observations": "...",
  "balanceCritertiaId": 2
}
```

**Tareas frontend afectadas:** 10 (enviar bien el criterio de reconfección).  
**Acción:** corregir el nombre del campo en el backend (o aceptar ambos como alias) y alinear con el frontend.

### 3.4 R-07 — Crear centro no acepta zonas ni devuelve ID

**Endpoint:** `POST /api/admin/distribution-center/create-distribution-center` (CTR-03)  
**Problema:** devuelve `204` sin cuerpo, no acepta `coveredZoneIds` y no devuelve el ID del centro creado. El frontend envía `logisticsProgram` y `coveredZoneIds`.  
**Tareas frontend afectadas:** 17 (guardar zonas al crear un centro).  
**Acción (opciones):**
- **Opción A (frontend en dos pasos):** crear centro, buscarlo por nombre, luego asociar zonas con `CTR-06` (`add-covered-zone`).
- **Opción B (backend):** modificar `Create` para aceptar `coveredZoneIds` y devolver el ID creado (`201` con `Location` o cuerpo con `id`).

### 3.5 R-08 — Filtro `supervisorId` ignorado ✅ RESUELTO (2026-12-09)

**Endpoint:** `GET /api/routes/filter` (ROUTE-03)  
**Problema:** el parámetro `supervisorId` se recibía pero no se aplicaba a la consulta (bug de reasignación de `query`).  
**Solución:** el handler ya reasigna `query` (`query = query.Where(r => r.Reviews.Any(rev => rev.SupervisorId == request.SupervisorId))`). Se añadió cobertura de regresión en `tests/Application.UnitTests/Routes/GetRouteByFilterTests.cs`.  
**Tareas frontend afectadas:** ninguna crítica, pero afecta filtrado de rutas por supervisor.

### 3.6 R-09 — Reporte por centro sin alcance y `totalStops` cuenta pedidos

**Endpoint:** `GET /api/delivery/reports/by-center` (DEL-03)  
**Problemas:**
1. No filtra por centro del coordinador: devuelve datos de todos los centros.
2. El campo `totalStops` cuenta **pedidos**, no paradas reales.  
**Tareas frontend afectadas:** 5 (dashboard/reportes).  
**Acción:** añadir filtrado por centro autorizado al coordinador y corregir la semántica de `totalStops` (o documentar la etiqueta).

### 3.7 R-10 — Nombre del coordinador placeholder y `InProgress`

**Endpoint:** `GET /api/reschedulings` y `POST /api/reschedulings/{id}/resolve`  
**Problemas:**
1. `resolverCoordinatorName` siempre devuelve `"Coordinador"` (nombre real no resuelto).
2. El estado `InProgress` existe en el enum `ReschedulingStatus` pero ningún endpoint lo asigna.  
**Tareas frontend afectadas:** 18 (mejorar reprogramaciones).  
**Acción:** resolver el nombre real del coordinador desde la entidad `LogisticsCoordinator`/`ApplicationUser` y definir la transición a `InProgress`.

### 3.8 R-11 — Repartidores sin centros asignados en la lista ✅ RESUELTO (2026-12-09)

**Endpoint:** `GET /api/admin/manage-roles/delivery-persons` (ROLE-08)  
**Problema:** `DeliveryPersonDto` no incluía `distributionCenterIds`.  
**Solución:** el DTO expone `DistributionCenterIds` (los IDs de los centros asignados). Los nombres de centros siguen sin incluirse.  
**Tareas frontend afectadas:** ninguna crítica, pero limita la UI de administración.

### 3.9 R-13 — Seguridad: refresh, cookie `httpOnly`, `429`

**Problemas:**
1. Los refresh tokens viven en memoria (`RefreshTokenStore` en memoria) y se pierden al reiniciar el backend.
2. No hay cookie `httpOnly` para el refresh token; viaja en `localStorage` desde el frontend.
3. No hay rate limiting (`429`) ni bloqueo por intentos fallidos de login.  
**Tareas frontend afectadas:** 25 (almacenamiento del refresh token).  
**Acción:** decidir estrategia: cookie `httpOnly` + `withCredentials` en el frontend, o documentar el riesgo de `localStorage`. Implementar `429` y bloqueo de cuenta si está en alcance de seguridad.

---

## 4. Tareas del frontend bloqueadas por el backend

La siguiente tabla relaciona cada tarea del frontend (`tasklist.md` y `ui-ux-tasks.md`) con la brecha del backend que la bloquea, y qué se necesita para desbloquearla.

| Tarea | Nombre | Bloqueada por | Qué se necesita del backend |
|-------|--------|---------------|------------------------------|
| 5 | Dashboard y reportes sin mocks | DASH-01, REP-01 | `GET /api/dashboard/summary` y `GET /api/reports/{reportId}`, o confirmar que no están en alcance |
| 6 | Smoke test con backend real por rol | Varias (R-02, R-03, etc.) | Que los endpoints existan y respondan correctamente para los 4 roles |
| 9 | Mostrar el estado real de las rutas | R-03 | `reviewState` / `latestReview` en `RouteDto` |
| 10 | Enviar bien el criterio de reconfección | R-05 | Aceptar `newBalanceCriterionId` (o corregir `balanceCritertiaId`) |
| 11 | Catálogo de centros y zonas para el coordinador | R-02 | Lectura de centros/zonas para `LogisticsCoordinator` |
| 12 | Alinear navegación, botones y permisos | R-02, R-18 | Permisos reales alineados con la UI |
| 17 | Guardar zonas al crear un centro | R-07 | `create-distribution-center` que acepte zonas y devuelva ID (o usar dos pasos) |
| 18 | Mejorar reprogramaciones | R-10 | Nombre real del coordinador y transición `InProgress` |
| 21 | Decidir qué hacer con "Clasificar" | ORD-04 | Endpoint de clasificación o confirmar eliminación del botón |
| 25 | Decidir almacenamiento del refresh token | R-13 | Cookie `httpOnly` para refresh, o documento de riesgo |
| 28 | E2E con Playwright | DASH-01, REP-01, ORD-04, R-02, R-03 | Todos los endpoints de los flujos E2E implementados |

---

## 5. Endpoints existentes (para referencia rápida)

Extraído de `docs/endpoints.md` §4 (mapa de endpoints). Los que faltan están marcados como "No existe" en la sección 2 de este documento.

| Grupo | Endpoints implementados |
|-------|-------------------------|
| Auth (10) | login, 2fa/verify, 2fa/resend, refresh, me, logout, change-password, register, forgot, reset |
| Pedidos (3) | POST `/api/Orders`, GET `/api/Orders`, GET `/api/Orders/{id}` |
| Paradas (4) | GET `/api/stops`, POST `/api/stops/create-stop`, PUT `/api/stops/{id}`, DELETE `/api/stops/{id}` |
| Rutas (4) | POST `/api/routes/generate`, POST `/api/routes/add-review`, GET `/api/routes/filter`, GET `/api/routes/{id}/map` |
| Criterios (3) | GET `/api/balance-criteria/get-all`, POST `/api/balance-criteria/create-balance-criterion`, DELETE `/api/balance-criteria/{id}` |
| Admin roles (11) | 6× crear, 5× consultar/asignar rol |
| Centros (11) | get-all, get-by-id, create, update, delete, add/remove covered-zone, add/remove logistics-coordinators, add/remove delivery-persons |
| Zonas (4) | get-all, create, update, delete |
| Entregas (3) | GET `/api/delivery/routes`, POST `/api/delivery/routes/{routeId}/stops/{orderId}`, GET `/api/delivery/reports/by-center` |
| Reprogramaciones (3) | GET `/api/reschedulings`, POST `/api/reschedulings`, POST `/api/reschedulings/{id}/resolve` |
| **No existen** | `GET /api/dashboard/summary`, `GET /api/reports/{reportId}`, clasificación de pedidos |

---

## 6. Usuarios y datos de seed (para pruebas)

| Correo | Contraseña | Rol |
|--------|------------|-----|
| `carlos@demo.dev` | `Password123!` | Administrator |
| `ana@demo.dev` | `Password123!` | LogisticsCoordinator |
| `sofia@demo.dev` | `Password123!` | OperationsSupervisor |
| `marco@demo.dev` | `Password123!` | DeliveryPerson |
| `administrator@localhost` | `Administrator1!` | Administrator (plantilla) |

**Nota:** no hay 2FA habilitado en los usuarios demo. El flujo de 2FA existe en el frontend y backend, pero no se puede probar con el seed actual sin habilitarlo en Identity.

Datos demo: zonas `Centro`, `Vedado`, `Plaza`; centro `Centro Habana` (cubre las tres zonas); 3 paradas; 3 pedidos; criterio `Equilibrio base`. Se crean al arrancar en Development (`ApplicationDbContextInitialiser.SeedDemoDataAsync`).

---

## 7. Próximos pasos sugeridos (backend)

1. **Alta prioridad (bloquean frontend):**
   - Implementar `GET /api/dashboard/summary` o confirmar "Pendiente de backend" definitivo.
   - Implementar `GET /api/reports/{reportId}` para los seis reportes, o quitar la interfaz del frontend.
   - Definir si se implementa clasificación de pedidos (`ORD-04`) o eliminar el botón "Clasificar".
   - Ampliar lectura de centros/zonas al coordinador (`R-02`).
   - Añadir `reviewState`/`latestReview` a `RouteDto` (`R-03`).
   - Acordar el campo `balanceCritertiaId` / `newBalanceCriterionId` (`R-05`).

2. **Media prioridad:**
   - Permitir que `create-distribution-center` acepte zonas y devuelva ID (`R-07`).
   - ~~Corregir `supervisorId` en filtro de rutas (`R-08`).~~ Resuelto 2026-12-09.
   - Filtrar reporte por centro y corregir `totalStops` (`R-09`).
   - Resolver nombre real del coordinador y transición `InProgress` (`R-10`).

3. **Baja prioridad (seguridad y pulido):**
   - Cookie `httpOnly` para refresh token y/o `429` (`R-13`).
   - ~~Incluir `distributionCenterIds` en `DeliveryPersonDto` (`R-11`).~~ Resuelto 2026-12-09.
   - Corregir erratas de contrato (`balanceCritertiaId`, `logisticProgram`, `cordinator`, etc.) (`R-16`).

---

## 8. Cómo sincronizar con el frontend

- Cualquier cambio en un endpoint debe reflejarse en `docs/endpoints.md` en el mismo cambio (regla de trabajo del frontend).
- Los pendientes de backend deben documentarse con responsable en `frontend/Tasks_Folder/tasklist.md` y `docs/endpoints.md`.
- El frontend mantiene flags en `frontend/src/api/capabilities.ts` (`dashboardSummary`, `reports`) que se activan cuando el backend implementa el endpoint.
