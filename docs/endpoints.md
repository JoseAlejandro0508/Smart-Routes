# Contrato de API — Smart Routes

| Metadato | Valor |
|---|---|
| Versión | 1.0 |
| Estado | Verificado contra el código fuente |
| Backend de referencia | `develop@2831109` (2026-11-22) |
| Fecha de revisión | 2026-11-25 |
| Fuentes | `src/Web/Endpoints`, `src/Application`, `src/Domain` |
| Ámbito | API de producto; excluye endpoints de plantilla |
| Documento relacionado | [`frontend/Tasks_Folder/tasklist.md`](../frontend/Tasks_Folder/tasklist.md) |

## Resumen

- El backend expone **61 endpoints de producto**.
- La autenticación usa **JWT Bearer**: access token de 15 minutos y refresh token de 7 días con rotación.
- Los enums se serializan como texto; los errores usan `ProblemDetails`.
- La clasificación de pedidos existe como `PATCH /api/Orders/{id}/classification`, limitada al coordinador que ingresó el pedido y a los pedidos en estado `Pending`.
- Los mayores riesgos de integración son: estado de revisión de rutas, forma de la lista de pedidos y el campo `balanceCritertiaId`.
- Los detalles de implementación y las brechas se documentan en las secciones [16](#16-hallazgos-de-integración) y [17](#17-trazabilidad).

> **Lectura rápida:** Resumen → Vista rápida → Hallazgos de severidad alta.

### Vista rápida

| Módulo | Endpoints | Estado | Observación |
|---|---:|---|---|
| Auth | 10 | Implementado | Refresh en cookie `httpOnly`; 2FA demo activo |
| Pedidos | 4 | Implementado | Lista con cabeceras de paginación; clasificación en `PATCH /api/Orders/{id}/classification` |
| Paradas | 4 | Implementado | Crear/editar responde `204` sin cuerpo (contrato esperado) |
| Rutas | 4 | Implementado | `status` derivado de la última revisión |
| Criterios | 3 | Implementado | |
| Admin roles | 11 | Implementado | ROLE-08 incluye los centros asignados |
| Centros | 12 | Implementado | Lectura admin/coordinador/supervisor (CTR-01/02) y por alcance vía `CTR-12`; el alta devuelve ID y las zonas se asocian con `CTR-06` |
| Zonas | 4 | Implementado | Lectura abierta a autenticados; escritura solo admin |
| Entregas | 4 | Implementado | Reporte con alcance por rol; disponibilidad del repartidor |
| Reprogramaciones | 3 | Implementado | |
| Dashboard | 1 | Implementado | El frontend ya lo consume (`dashboardSummary: true`) |
| Reportes | 1 | Implementado | Los seis reportes de `reports.api.ts`; el frontend ya lo consume (`reports: true`) |

**Total implementado:** 61 endpoints de producto. **Total ausente:** 0 capacidades.

### Método de verificación

Este documento se construyó por **revisión estática** de:

1. El registro de endpoints y sus políticas de autorización.
2. Los DTO de solicitud y respuesta.
3. Los validadores y las reglas de negocio.
4. El manejador global de excepciones.

No se ejecutaron pruebas de integración contra una instancia viva. Los códigos `401`/`403` generados por el middleware pueden no incluir cuerpo; los `400`, `404` y `409` de la capa de aplicación sí devuelven `ProblemDetails`.

---

## 1. Guía de lectura

| Convención | Significado |
|---|---|
| `AUTH-01`, `ORD-02`, etc. | Identificador estable para trazabilidad |
| `Público` | No requiere token |
| `Bearer` | Requiere `Authorization: Bearer <accessToken>` |
| `Rol` | Rol mínimo requerido, además del token |
| `200`, `201`, `204` | Respuesta exitosa documentada |
| `—` | Sin cuerpo de respuesta |
| `?` | Campo o parámetro opcional |
| `string (GUID)` | Identificador de usuario |
| `Parcial` | El endpoint existe, pero el contrato tiene una limitación conocida |
| `No existe` | El frontend lo espera, pero el backend no lo implementa |

### Estados de integración

| Estado | Criterio |
|---|---|
| **Implementado** | Endpoint disponible y contrato estable |
| **Parcial** | Endpoint disponible con una brecha documentada |
| **No existe** | Capacidad ausente en el backend |

---

## 2. Convenciones

| Tema | Regla |
|---|---|
| Base URL | `/api`; el frontend usa `VITE_API_URL=/api` y Vite lo proxea |
| Formato | JSON UTF-8 (`Content-Type: application/json`) |
| Autenticación | `Authorization: Bearer <accessToken>` |
| Access token | JWT, 15 minutos por defecto |
| Refresh token | Opaco, 7 días por defecto, un solo uso y con rotación |
| IDs de entidad | Enteros |
| IDs de usuario | `string` con formato GUID |
| Fechas | `DateOnly`: `YYYY-MM-DD`; `DateTimeOffset`: ISO 8601 con zona |
| Decimales | Números JSON |
| Enums | Texto (`JsonStringEnumConverter`) |
| Rutas | ASP.NET Core no distingue mayúsculas/minúsculas |
| CORS | Orígenes configurados; credenciales habilitadas para la cookie de refresh |
| Paginación | Solo `GET /api/Orders`, mediante cabeceras |

### 2.1 Errores

```json
{
  "type": "https://tools.ietf.org/html/rfc9110#section-15.5.1",
  "title": "One or more validation errors occurred.",
  "status": 400,
  "detail": "Detalle opcional",
  "errors": {
    "Description": ["Description must not be empty."]
  }
}
```

| Código | Uso |
|---|---|
| `200` | Correcto con cuerpo |
| `201` | Recurso creado; incluye `Location` |
| `204` | Correcto sin cuerpo |
| `400` | Validación o regla de negocio |
| `401` | Sin autenticar o token inválido/expirado |
| `403` | Autenticado sin rol o permiso |
| `404` | Recurso inexistente |
| `409` | Conflicto con el estado actual |
| `429` | Límite de peticiones superado (endpoints de credenciales) |
| `500` | Error no controlado |

### 2.2 Paginación

`GET /api/Orders` devuelve un **array** y expone los totales en cabeceras:

```http
X-Total-Count: 45
X-Page-Number: 2
X-Page-Size: 20
```

No hay otros endpoints paginados en el cuerpo.

### 2.3 Enums

| Enum | Valores |
|---|---|
| `DeliveryType` | `Parcel`, `Documents`, `Perishable` |
| `OrderPriority` | `Low`, `Medium`, `Urgent` |
| `OrderStatus` | `Pending`, `InRoute`, `Delivered`, `Returned` |
| `DeliveryResult` | `Successful`, `Failed` |
| `ReviewDecision` | `Pending`, `Approved`, `Rejected` |
| `BalanceMetric` | `OrderCount`, `DeliveryTypeProportion`, `ZoneCount`, `TotalWeight`, `StopCount` |
| `ComparisonOperator` | `LessThanOrEqual`, `GreaterThanOrEqual`, `Equal` |
| `ReschedulingStatus` | `Pending`, `InProgress`, `Resolved` |
| `ManualResolution` | `Reassigned`, `Rescheduled`, `ReturnedToWarehouse` |
| `UserRole` | `Administrator`, `LogisticsCoordinator`, `OperationsSupervisor`, `DeliveryPerson` |

> `ReviewDecision.Pending` no se acepta en `POST /api/routes/add-review`; solo `Approved` o `Rejected`.

---

## 3. Roles y autorización

| Rol | Responsabilidad |
|---|---|
| `Administrator` | Usuarios, centros, zonas, reportes y configuración |
| `LogisticsCoordinator` | Pedidos, rutas, criterios, reprogramaciones y reportes |
| `OperationsSupervisor` | Revisión de rutas y reportes |
| `DeliveryPerson` | Rutas asignadas, entregas y solicitudes de reprogramación |

### Matriz resumida

| Grupo | Admin | Coordinador | Supervisor | Repartidor | Público |
|---|---:|---:|---:|---:|---:|
| Auth login/register/forgot/reset/2FA/refresh |  |  |  |  | Sí |
| Auth me/logout/change-password | Sí | Sí | Sí | Sí |  |
| Pedidos |  | Sí |  |  |  |
| Paradas: listar | Sí | Sí | Sí | Sí |  |
| Paradas: escribir | Sí | Sí |  |  |  |
| Rutas: generar |  | Sí |  |  |  |
| Rutas: revisar |  |  | Sí |  |  |
| Rutas: filtrar/mapa | Sí | Sí | Sí | Sí |  |
| Criterios: listar | Sí | Sí | Sí | Sí |  |
| Criterios: escribir | Sí | Sí |  |  |  |
| Admin roles | Sí | Parcial | Parcial |  |  |
| Centros y zonas | Sí |  |  |  |  |
| Entregas: rutas/registro |  |  |  | Sí |  |
| Entregas: reporte por centro | Sí | Sí | Sí |  |  |
| Reprogramaciones: listar | Sí | Sí | Sí | Sí |  |
| Reprogramaciones: crear |  |  |  | Sí |  |
| Reprogramaciones: resolver |  | Sí |  |  |  |

> La navegación del frontend aún no coincide con esta matriz. Ver [hallazgos](#16-hallazgos-de-integración).

---

## 4. Mapa de endpoints

| ID | Método | Ruta | Rol | Éxito |
|---|---|---|---|---|
| AUTH-01 | POST | `/api/auth/login` | Público | 200 |
| AUTH-02 | POST | `/api/auth/2fa/verify` | Público | 200 |
| AUTH-03 | POST | `/api/auth/2fa/resend` | Público | 200/204 |
| AUTH-04 | POST | `/api/auth/refresh` | Público | 200 |
| AUTH-05 | GET | `/api/auth/me` | Bearer | 200 |
| AUTH-06 | POST | `/api/auth/logout` | Bearer | 204 |
| AUTH-07 | POST | `/api/auth/change-password` | Bearer | 204 |
| AUTH-08 | POST | `/api/auth/register` | Público | 201 |
| AUTH-09 | POST | `/api/auth/forgot` | Público | 200 |
| AUTH-10 | POST | `/api/auth/reset` | Público | 204 |
| AUTH-11 | GET | `/api/auth/email-available` | Público | 200 |
| AUTH-12 | POST | `/api/auth/register/verify` | Público | 200 |
| AUTH-13 | POST | `/api/auth/register/resend` | Público | 200 |
| ORD-01 | POST | `/api/Orders` | Coordinador | 201 |
| ORD-02 | GET | `/api/Orders` | Coordinador | 200 |
| ORD-03 | GET | `/api/Orders/{id}` | Coordinador | 200 |
| ORD-04 | PATCH | `/api/Orders/{id}/classification` | Coordinador | 200 |
| STOP-01 | GET | `/api/stops` | Bearer | 200 |
| STOP-02 | POST | `/api/stops/create-stop` | Coordinador/Admin | 204 |
| STOP-03 | PUT | `/api/stops/{stopId}` | Coordinador/Admin | 204 |
| STOP-04 | DELETE | `/api/stops/{stopId}` | Coordinador/Admin | 204 |
| ROUTE-01 | POST | `/api/routes/generate` | Coordinador | 200 |
| ROUTE-02 | POST | `/api/routes/add-review` | Supervisor | 204 |
| ROUTE-03 | GET | `/api/routes/filter` | Bearer | 200 |
| ROUTE-04 | GET | `/api/routes/{id}/map` | Bearer | 200 |
| BAL-01 | GET | `/api/balance-criteria/get-all` | Bearer | 200 |
| BAL-02 | POST | `/api/balance-criteria/create-balance-criterion` | Coordinador/Admin | 200 |
| BAL-03 | DELETE | `/api/balance-criteria/{id}` | Coordinador/Admin | 204 |
| ROLE-01 | POST | `/api/admin/manage-roles/create-delivery-person` | Admin | 204 |
| ROLE-02 | POST | `/api/admin/manage-roles/create-operations-supervisor` | Admin | 204 |
| ROLE-03 | POST | `/api/admin/manage-roles/create-logistics-cordinator` | Admin | 204 |
| ROLE-04 | POST | `/api/admin/manage-roles/create-delivery-person-full` | Admin | 201 |
| ROLE-05 | POST | `/api/admin/manage-roles/create-coordinator-full` | Admin | 201 |
| ROLE-06 | POST | `/api/admin/manage-roles/create-supervisor-full` | Admin | 201 |
| ROLE-07 | GET | `/api/admin/manage-roles/users` | Admin | 200 |
| ROLE-08 | GET | `/api/admin/manage-roles/delivery-persons` | Admin/Coord/Sup | 200 |
| ROLE-09 | GET | `/api/admin/manage-roles/coordinators` | Bearer | 200 |
| ROLE-10 | GET | `/api/admin/manage-roles/supervisors` | Admin | 200 |
| ROLE-11 | PUT | `/api/admin/manage-roles/users/{userId}/role` | Admin | 204 |
| CTR-01 | GET | `/api/admin/distribution-center/get-all` | Admin, coordinador, supervisor | 200 |
| CTR-02 | GET | `/api/admin/distribution-center/{id}` | Admin, coordinador, supervisor | 200 |
| CTR-03 | POST | `/api/admin/distribution-center/create-distribution-center` | Admin | 204 |
| CTR-04 | PUT | `/api/admin/distribution-center/{id}` | Admin | 204 |
| CTR-05 | DELETE | `/api/admin/distribution-center/{id}` | Admin | 204 |
| CTR-06 | POST | `/api/admin/distribution-center/add-covered-zone` | Admin | 204 |
| CTR-07 | DELETE | `/api/admin/distribution-center/remove-covered-zones` | Admin | 204 |
| CTR-08 | POST | `/api/admin/distribution-center/add-logistics-coordinators` | Admin | 204 |
| CTR-09 | DELETE | `/api/admin/distribution-center/remove-logistics-coordinators` | Admin | 204 |
| CTR-10 | POST | `/api/admin/distribution-center/add-delivery-persons` | Admin | 204 |
| CTR-11 | DELETE | `/api/admin/distribution-center/remove-delivery-persons` | Admin | 204 |
| CTR-12 | GET | `/api/distribution-center/get-by-filter` | Bearer | 200 |
| ZONE-01 | GET | `/api/admin/zones/get-all` | Bearer | 200 |
| ZONE-02 | POST | `/api/admin/zones/create-zone` | Admin | 204 |
| ZONE-03 | PUT | `/api/admin/zones/{zoneId}` | Admin | 204 |
| ZONE-04 | DELETE | `/api/admin/zones/{zoneId}` | Admin | 204 |
| DEL-01 | GET | `/api/delivery/routes` | Repartidor | 200 |
| DEL-02 | POST | `/api/delivery/routes/{routeId}/stops/{orderId}` | Repartidor | 200 |
| DEL-03 | GET | `/api/delivery/reports/by-center` | Admin/Coord/Sup/Repartidor | 200 |
| RESCH-01 | GET | `/api/reschedulings` | Bearer | 200 |
| RESCH-02 | POST | `/api/reschedulings` | Repartidor | 201 |
| RESCH-03 | POST | `/api/reschedulings/{id}/resolve` | Coordinador | 200 |

---

## 5. Auth

**Fuente:** `src/Web/Endpoints/Auth.cs`.

### 5.1 Endpoints

| ID | Método | Ruta | Auth | Éxito | Errores |
|---|---|---|---|---|---|
| AUTH-01 | POST | `/api/auth/login` | Público | 200 | 401, 429 |
| AUTH-02 | POST | `/api/auth/2fa/verify` | Público | 200 | 401, 429 |
| AUTH-03 | POST | `/api/auth/2fa/resend` | Público | 200/204 | 429 |
| AUTH-04 | POST | `/api/auth/refresh` | Público | 200 | 401 |
| AUTH-05 | GET | `/api/auth/me` | Bearer | 200 | 401 |
| AUTH-06 | POST | `/api/auth/logout` | Bearer | 204 | 401 |
| AUTH-07 | POST | `/api/auth/change-password` | Bearer | 204 | 400, 401 |
| AUTH-08 | POST | `/api/auth/register` | Público | 201 | 400 |
| AUTH-09 | POST | `/api/auth/forgot` | Público | 200 | 429 |
| AUTH-10 | POST | `/api/auth/reset` | Público | 204 | 400 |
| AUTH-11 | GET | `/api/auth/email-available` | Público | 200 | 400, 429 |
| AUTH-12 | POST | `/api/auth/register/verify` | Público | 200 | 400, 429 |
| AUTH-13 | POST | `/api/auth/register/resend` | Público | 200 | 429 |

### 5.2 Modelos

**`TokenPair`**

| Campo | Tipo | Descripción |
|---|---|---|
| `accessToken` | string | JWT de acceso |
| `refreshToken` | string | Token opaco de refresco |
| `expiresIn` | number | Segundos de vida del access token |
| `tokenType` | string | `Bearer` |

**`TwoFactorChallenge`**

| Campo | Tipo | Descripción |
|---|---|---|
| `requiresTwoFactor` | boolean | Siempre `true` |
| `challengeToken` | string | Token temporal de 5 minutos |
| `channel` | string | `"totp"` (autenticador), `"email"`, `"sms"` o `"local"` (sin proveedor real) |
| `email` | string \| null | Correo enmascarado que recibe el código |
| `phoneNumber` | string \| null | Teléfono enmascarado (si la cuenta tiene) |
| `devCode` | string \| null | Sin proveedor real: código para probar sin coste |

**`UserResponse`**

| Campo | Tipo | Descripción |
|---|---|---|
| `id` | string (GUID) | Identificador |
| `name` | string | Nombre visible |
| `email` | string | Correo |
| `role` | string | Primer rol asignado |

**`EmailAvailability`**

| Campo | Tipo | Descripción |
|---|---|---|
| `available` | boolean | `true` si ningún usuario usa ese correo |

**`RegisterPending`**

| Campo | Tipo | Descripción |
|---|---|---|
| `id` | string (GUID) | Identificador del usuario creado |
| `requiresVerification` | boolean | Siempre `true` |
| `verificationChannel` | string | `"email"`, `"sms"` o `"local"` según la configuración |
| `email` | string | Correo enmascarado |
| `phoneNumber` | string \| null | Teléfono enmascarado si se indicó |
| `expiresInMinutes` | number | Vida del código (10 minutos) |
| `devCode` | string \| null | Sin proveedor real: código para probar sin coste |

**`ForgotResponse`**

| Campo | Tipo | Descripción |
|---|---|---|
| `sent` | boolean | Siempre `true`; no revela si la cuenta existe |
| `email` | string | Solo Development/Testing |
| `token` | string | Enlace clásico de restablecimiento (solo Development/Testing) |
| `verificationChannel` | string | `"email"`, `"sms"` o `"local"` (solo Development/Testing) |
| `maskedEmail` | string \| null | Correo enmascarado que recibe el código (solo Development/Testing) |
| `phoneNumber` | string \| null | Teléfono enmascarado (solo Development/Testing) |
| `devCode` | string \| null | Sin proveedor real: código para probar sin coste |

### 5.3 Solicitudes

| ID | Body |
|---|---|
| AUTH-01 | `{ "email": "string", "password": "string" }` |
| AUTH-02 | `{ "challengeToken": "string", "code": "string" }` |
| AUTH-03 | `{ "challengeToken": "string" }` (necesario para el reenvío del código) |
| AUTH-04 | `{ "refreshToken": "string" }` opcional si se envía la cookie `refreshToken` |
| AUTH-06 | `{ "refreshToken": "string" }` opcional |
| AUTH-07 | `{ "currentPassword": "string", "newPassword": "string" }` |
| AUTH-08 | `{ "name": "string", "email": "string", "phoneNumber": "+52 55 1234 5678" (opcional), "password": "string" }` |
| AUTH-09 | `{ "email": "string" }` |
| AUTH-10 | `{ "token": "string", "newPassword": "string" }` o `{ "email": "string", "code": "123456", "newPassword": "string" }` |
| AUTH-11 | Query: `?email=persona@dominio.com` |
| AUTH-12 | `{ "email": "string", "code": "123456" }` |
| AUTH-13 | `{ "email": "string" }` |

### 5.4 Reglas y notas

- `AUTH-01`: el usuario debe estar activo y con la cuenta verificada (`403` si no). Si tiene TOTP responde `TwoFactorChallenge` con `channel="totp"`; si la cuenta pide un código (registros nuevos, el admin y cuentas que nunca han iniciado sesión) responde con el canal usado (`email`, `sms` o `local`), el destino enmascarado y, en Development/Testing sin proveedor real, `devCode`. Sin segundo factor responde `TokenPair`.
- `AUTH-03`: el TOTP no necesita reenvío (`204`). Con código emite uno nuevo por el canal configurado y responde `200`; la respuesta es genérica y no revela la cuenta.
- `AUTH-04`: el refresh es de un solo uso; el anterior queda revocado. Acepta el token del cuerpo o la cookie `refreshToken` (`httpOnly`, `Path=/api/auth`).
- `AUTH-06`: con `refreshToken` (cuerpo o cookie) revoca ese token; sin token, revoca todos los del usuario. Borra la cookie.
- `AUTH-07`: revoca todos los refresh tokens y borra la cookie. El access token actual sigue válido hasta expirar.
- `AUTH-08`: crea la cuenta sin rol y sin activar; el teléfono es opcional (E.164 si se indica), envía un código de 6 dígitos por el canal configurado y responde `RegisterPending`. El rol `LogisticsCoordinator` se asigna al verificar. Responde `400` si el teléfono no tiene formato internacional.
- `AUTH-09`: conserva el enlace clásico (token de Identity) y envía además un código de un solo uso por correo, SMS o modo local. Responde siempre `200` genérico para no enumerar cuentas.
- `AUTH-10`: acepta el enlace (`token`) o el código (`email` + `code`). Con código, se canjea una sola vez y después se genera un token interno para completar el cambio.
- `AUTH-12`: canjea el código (10 minutos, máximo 5 intentos), activa la cuenta y asigna el rol. Responde `400` si el código no es válido o expiró.
- `AUTH-13`: reenvía un código nuevo; la respuesta es genérica y no revela si la cuenta existe.
- Los códigos (registro, login y recuperación) se guardan en la tabla `VerificationCodes` con hash, caducan a los 10 minutos, admiten 5 intentos y quedan consumidos al usarse: sobreviven a un reinicio pero no se pueden repetir.
- La entrega se elige automáticamente: correo SMTP si `Email` está configurado (`Provider=Smtp` con credenciales), si no SMS con Twilio (`Sms:Provider=Twilio`), y si no modo local. En local no se envía nada ni cuesta dinero: el código queda en el log del backend y, en Development/Testing, se devuelve como `devCode`.
- `AUTH-01` rechaza con `403` las cuentas aún no verificadas.
- `AUTH-09`: responde `204` para correo inexistente y en producción. En Development devuelve `200` con `{ email, token }` si el usuario existe.
- `AUTH-10`: el token de recuperación dura 15 minutos y es de un solo uso.
- `AUTH-11`: validación en tiempo real del formulario de registro. Responde `400` si el correo no tiene formato válido. Comparte el límite de 20 peticiones por minuto con el resto de endpoints de autenticación.
- `AUTH-01`/`02`/`03`/`09`/`10`: limitados por IP (5 intentos de login y 20 de 2FA/recuperación por minuto); al superarse responden `429`.
- `AUTH-08`/`11`/`13` comparten el límite de 20 peticiones por minuto; `AUTH-12` usa el estricto de login (5 intentos por minuto) para frenar la fuerza bruta sobre el código.
- Los refresh tokens se guardan (hasheados) en la tabla `RefreshTokens`: la sesión sobrevive a reinicios y se revoca de inmediato en logout o cambio de contraseña. Detalle en `docs/seguridad-auth.md`.

---

## 6. Pedidos

**Fuente:** `src/Web/Endpoints/Orders.cs`, `src/Application/Orders`.

### 6.1 Endpoints

| ID | Método | Ruta | Rol | Éxito | Errores |
|---|---|---|---|---|---|
| ORD-01 | POST | `/api/Orders` | Coordinador | 201 `OrderResponse` | 400, 401, 403, 404, 409 |
| ORD-02 | GET | `/api/Orders` | Coordinador | 200 `OrderResponse[]` | 400, 401, 403 |
| ORD-03 | GET | `/api/Orders/{id}` | Coordinador | 200 `OrderResponse` | 401, 403, 404 |
| ORD-04 | PATCH | `/api/Orders/{id}/classification` | Coordinador | 200 `OrderResponse` | 400, 401, 403, 404, 409 |

### 6.2 `OrderResponse`

| Campo | Tipo | Notas |
|---|---|---|
| `id` | number |  |
| `description` | string |  |
| `deliveryType` | enum | `Parcel`, `Documents`, `Perishable` |
| `priority` | enum | `Low`, `Medium`, `Urgent` |
| `weightKg` | number | kg |
| `entryDate` | date | `YYYY-MM-DD` |
| `deadlineAt` | datetime | ISO 8601 |
| `status` | enum | `Pending`, `InRoute`, `Delivered`, `Returned` |
| `distributionCenterId` | number |  |
| `stopId` | number |  |
| `centerName` | string |  |
| `zoneName` | string |  |
| `address` | string |  |

### 6.3 Crear pedido — ORD-01

```json
{
  "description": "Paquete de repuestos",
  "deliveryType": "Parcel",
  "priority": "Urgent",
  "weightKg": 4.5,
  "entryDate": "2026-11-25",
  "deadlineAt": "2026-11-26T18:00:00-05:00",
  "distributionCenterId": 1,
  "stopId": 1
}
```

| Campo | Regla |
|---|---|
| `description` | 1–500 caracteres |
| `weightKg` | > 0 |
| `entryDate` | Fecha válida, distinta de `0001-01-01` |
| `deadlineAt` | Fecha válida con día igual o posterior a `entryDate` |
| `distributionCenterId` | > 0 |
| `stopId` / `stop` | Exactamente uno de los dos |

Alternativa con parada por dirección:

```json
{
  "stop": {
    "address": "Calle 23 #456",
    "zoneId": 1
  }
}
```

- `stop.address`: 1–300 caracteres; `stop.zoneId`: > 0.
- El centro debe cubrir la zona de la parada.
- Si la parada no existe, se crea sin geocodificar.
- `403` si el coordinador no está autorizado para el centro.
- `409` si ya existe un pedido con el mismo centro, parada, tipo, descripción y fecha de entrada.

### 6.4 Listar pedidos — ORD-02

| Query | Tipo | Regla |
|---|---|---|
| `distributionCenterId` | int? | > 0 |
| `zoneId` | int? | > 0 |
| `deliveryType` | enum? |  |
| `priority` | enum? |  |
| `status` | enum? |  |
| `pageNumber` | int | Por defecto `1`, > 0 |
| `pageSize` | int | Por defecto `20`, entre 1 y 100 |

- Respuesta: **array** de `OrderResponse`.
- Totales en `X-Total-Count`, `X-Page-Number`, `X-Page-Size`.
- Solo devuelve pedidos de centros autorizados para el coordinador.

> **Brecha:** el frontend espera `{ items, pageNumber, pageSize, totalCount }` y `create` devuelve `number`. Ver [R-04](#16-hallazgos-de-integración).

### 6.5 Reclasificar pedido — ORD-04

```json
{
  "priority": "Urgent",
  "deliveryType": "Perishable",
  "stopId": 12
}
```

| Campo | Regla |
|---|---|
| `priority` | Enum `Low`, `Medium`, `Urgent`; opcional |
| `deliveryType` | Enum `Parcel`, `Documents`, `Perishable`; opcional |
| `stopId` | Parada existente; opcional y exclusivo con `stop` |
| `stop` | `{ address, zoneId }`; opcional y exclusivo con `stopId` |

- Debe enviarse al menos uno de los cuatro campos; si no, `400`.
- La zona no se almacena en el pedido: se deriva de la parada de destino.
- Alternativa con parada por dirección: `{ "stop": { "address": "Calle 23 #456", "zoneId": 1 } }`; si la parada no existe, se crea sin geocodificar.
- Solo el coordinador que ingresó el pedido puede reclasificarlo; otro coordinador del mismo centro recibe `403`.
- Solo se reclasifican pedidos en estado `Pending`; en cualquier otro estado se responde `409`, porque la clasificación ya quedó congelada en la ruta generada.
- El centro debe cubrir la zona de la nueva parada; si no, `400`.
- `409` si la nueva clasificación duplica otro pedido con el mismo centro, parada, tipo, descripción y fecha de entrada.
- Respuesta: `200` con el `OrderResponse` actualizado.

> **Brecha:** el frontend todavía no consume este endpoint; el issue `#35 [FE] 2.4` sigue abierto. Ver [§15.3](#153-clasificación--ord-04).

---

## 7. Paradas

**Fuente:** `src/Web/Endpoints/Stops.cs`, `src/Application/Stop`.

### 7.1 Endpoints

| ID | Método | Ruta | Rol | Éxito | Errores |
|---|---|---|---|---|---|
| STOP-01 | GET | `/api/stops` | Bearer | 200 `StopDto[]` | 400, 401 |
| STOP-02 | POST | `/api/stops/create-stop` | Coordinador/Admin | 204 | 400, 401, 403, 404 |
| STOP-03 | PUT | `/api/stops/{stopId}` | Coordinador/Admin | 204 | 400, 401, 403, 404, 409 |
| STOP-04 | DELETE | `/api/stops/{stopId}` | Coordinador/Admin | 204 | 401, 403, 404, 409 |

### 7.2 `StopDto`

| Campo | Tipo | Notas |
|---|---|---|
| `id` | number |  |
| `address` | string |  |
| `zoneId` | number |  |
| `zoneName` | string |  |
| `latitude` | number? | `null` si no está ubicada |
| `longitude` | number? | `null` si no está ubicada |

### 7.3 Crear/actualizar

```json
{
  "address": "Calle 23 #456",
  "zoneId": 1,
  "latitude": 23.136,
  "longitude": -82.381
}
```

| Campo | Regla |
|---|---|
| `address` | 1–300 caracteres |
| `zoneId` | > 0 |
| `latitude` | -90 a 90; junto con longitud o ninguna |
| `longitude` | -180 a 180; junto con latitud o ninguna |

- `GET /api/stops?zoneId=1` filtra por zona.
- `POST` y `PUT` devuelven **204 sin cuerpo**.
- Sin coordenadas, el backend intenta geocodificar la dirección.
- `POST` devuelve `400` si ya existe una parada con esa dirección en la zona y `404` si la zona no existe.
- `PUT` devuelve `404` si la parada o la zona no existen, `409` si la dirección ya existe en la zona y `400` si la nueva zona no cubre los pedidos existentes.
- `DELETE` devuelve `409` si la parada tiene pedidos o rutas.

> **Brecha:** el frontend espera un `Stop` al crear/actualizar; debe asumir `void`. Ver [R-06](#16-hallazgos-de-integración).

---

## 8. Rutas

**Fuente:** `src/Web/Endpoints/Routes.cs`, `src/Application/Routes`.

### 8.1 Endpoints

| ID | Método | Ruta | Rol | Éxito | Errores |
|---|---|---|---|---|---|
| ROUTE-01 | POST | `/api/routes/generate` | Coordinador | 200 `GeneratedRoute` | 400, 401, 403 |
| ROUTE-02 | POST | `/api/routes/add-review` | Supervisor | 204 | 400, 401, 403, 404 |
| ROUTE-03 | GET | `/api/routes/filter` | Bearer | 200 `Route[]` | 400, 401 |
| ROUTE-04 | GET | `/api/routes/{id}/map` | Bearer | 200 `RouteMap` | 401, 404 |

### 8.2 Modelos

**`RouteOrderDto`**

| Campo | Tipo |
|---|---|
| `id` | number |
| `description` | string |
| `deliveryType` | enum |
| `priority` | enum |
| `weightKg` | number |
| `deadlineAt` | datetime |
| `status` | enum |
| `stopId` | number |
| `stopAddress` | string |

**`RouteDto`**

| Campo | Tipo | Notas |
|---|---|---|
| `id` | number |  |
| `scheduledDate` | datetime |  |
| `generatorCoordinatorId` | string (GUID) |  |
| `distributionCenterId` | number |  |
| `deliveryPersonId` | string? (GUID) |  |
| `balanceCriterionId` | number |  |
| `ordersOrdered` | `RouteOrderDto[]` | Vacío si `withStops=false` |
| `balanceCriterion` | object? | `null` si `withBalanceCriterion=false` |
| `created` | datetime |  |
| `status` | enum | `PendingApproval`/`Approved`/`Rejected`, derivado de la última revisión (RF-12) |

> El `status` derivado de la última revisión cubre la necesidad de R-03 (`reviewState`/`latestReview`); el frontend aún debe consumirlo.

**`GeneratedRoute`**

```json
{
  "routeId": 10,
  "orders": []
}
```

### 8.3 Generar ruta — ROUTE-01

```json
{
  "scheduledDate": "2026-11-26T00:00:00-05:00",
  "deliveryPersonId": "guid-del-repartidor",
  "distributionCenterId": 1,
  "balanceCriterionId": 1
}
```

| Campo | Regla |
|---|---|
| `scheduledDate` | No anterior a hoy |
| `deliveryPersonId` | No vacío, GUID |
| `distributionCenterId` | > 0 |
| `balanceCriterionId` | > 0 |

- Devuelve `200`, no `201`.
- Crea la ruta y genera la asignación de pedidos.

### 8.4 Revisar ruta — ROUTE-02

Con criterio existente:

```json
{
  "routeId": 10,
  "decision": "Rejected",
  "observations": "Reducir la carga del repartidor.",
  "balanceCritertiaId": 2
}
```

Con criterio nuevo:

```json
{
  "routeId": 10,
  "decision": "Rejected",
  "observations": "Reducir la carga del repartidor.",
  "balanceCriteria": {
    "name": "Carga ligera",
    "description": "Máximo de pedidos por ruta.",
    "customBalancedParameters": [
      {
        "name": "Máximo de pedidos",
        "metric": "OrderCount",
        "operator": "LessThanOrEqual",
        "appliedValue": 10
      }
    ]
  }
}
```

| Regla | Detalle |
|---|---|
| `decision` | `Approved` o `Rejected`; nunca `Pending` |
| Aprobación | `balanceCritertiaId` y `balanceCriteria` deben ser `null` |
| Rechazo | Exactamente uno de `balanceCritertiaId` o `balanceCriteria` |
| Observaciones | Obligatorias al rechazar |
| Criterio nuevo | `name` ≤ 50, `description` ≤ 200, `customBalancedParameters` no vacío |

- `204` si se registra.
- `404` si la ruta o el criterio no existen.
- Si hay criterio, se dispara la regeneración.
- **Nota de integración (2026-12-02):** el campo backend conserva la errata `balanceCritertiaId`; el frontend ya envía ese nombre exacto. La corrección de la errata puede coordinarse en backend por separado.

### 8.5 Filtrar rutas — ROUTE-03

| Query | Tipo | Semántica |
|---|---|---|
| `scheduleBefore` | datetime? | `ScheduledDate <= valor` |
| `scheduleLast` | datetime? | `ScheduledDate >= valor` |
| `id` | int? | > 0 |
| `distributionCenterId` | int? | > 0 |
| `balanceCriterionId` | int? | > 0 |
| `deliveryPersonId` | string? | GUID |
| `logisticCoordiantorId` | string? | GUID del generador (typo real) |
| `supervisorId` | string? | Rutas con alguna revisión de ese supervisor |
| `withStops` | bool? | `true` por defecto |
| `withBalanceCriterion` | bool? | `true` por defecto |
| `state` | enum? | `Pending`, `Approved`, `Rejected` |

- `state=Pending` devuelve rutas **sin ninguna revisión**.
- `state=Approved`/`Rejected` devuelve rutas con **alguna** revisión de esa decisión, no la última.
- `supervisorId` filtra por las revisiones del supervisor indicado.
- No hay paginación.
- Cualquier autenticado ve todas las rutas.

### 8.6 Mapa — ROUTE-04

```json
{
  "routeId": 10,
  "scheduledDate": "2026-11-26T00:00:00-05:00",
  "center": {
    "id": 1,
    "name": "Centro Habana",
    "latitude": 23.132,
    "longitude": -82.374
  },
  "stops": [
    {
      "visitOrder": 1,
      "stopId": 1,
      "address": "Calle 23 #456",
      "zoneId": 1,
      "latitude": 23.136,
      "longitude": -82.381,
      "orders": [
        {
          "id": 1,
          "description": "Paquete de repuestos",
          "priority": "Urgent",
          "deliveryType": "Parcel",
          "weightKg": 4.5,
          "deadlineAt": "2026-11-26T18:00:00-05:00",
          "status": "Pending"
        }
      ]
    }
  ],
  "path": {
    "latLngs": [[23.132, -82.374], [23.136, -82.381]],
    "distanceMeters": 1200,
    "durationSeconds": 300,
    "source": "osrm"
  }
}
```

- `latLngs` usa `[latitud, longitud]`, listo para Leaflet.
- `path` puede ser `null` si hay menos de dos puntos ubicados.
- `source`: `osrm` o `estimated`.

---

## 9. Criterios de equilibrio

**Fuente:** `src/Web/Endpoints/BalanceCriteria.cs`, `src/Application/BalanceCriterion`.

### 9.1 Endpoints

| ID | Método | Ruta | Rol | Éxito | Errores |
|---|---|---|---|---|---|
| BAL-01 | GET | `/api/balance-criteria/get-all` | Bearer | 200 `BalanceCriterion[]` | 401 |
| BAL-02 | POST | `/api/balance-criteria/create-balance-criterion` | Coordinador/Admin | 200 `number` | 400, 401, 403 |
| BAL-03 | DELETE | `/api/balance-criteria/{id}` | Coordinador/Admin | 204 | 400, 401, 403, 404 |

### 9.2 Modelo

```json
{
  "id": 1,
  "name": "Equilibrio base",
  "description": "Criterio predefinido por tipo de entrega.",
  "authorCoordinatorId": null,
  "isPredefined": true,
  "parameters": [
    {
      "id": 1,
      "name": "Proporción de paquetería",
      "metric": "DeliveryTypeProportion",
      "operator": "GreaterThanOrEqual",
      "appliedValue": 0.4,
      "targetDeliveryType": "Parcel",
      "balanceCriterionId": 1
    }
  ]
}
```

### 9.3 Crear — BAL-02

```json
{
  "name": "Carga ligera",
  "description": "Máximo de pedidos y peso por ruta.",
  "customBalancedParameters": [
    {
      "name": "Máximo de pedidos",
      "metric": "OrderCount",
      "operator": "LessThanOrEqual",
      "appliedValue": 10
    },
    {
      "name": "Proporción de paquetería",
      "metric": "DeliveryTypeProportion",
      "operator": "GreaterThanOrEqual",
      "appliedValue": 0.4,
      "deliveryType": "Parcel"
    }
  ]
}
```

| Regla | Detalle |
|---|---|
| `name` | 1–50 caracteres |
| `description` | 1–200 caracteres |
| Parámetros | No vacío |
| Métricas | Una por tipo, salvo `DeliveryTypeProportion` |
| Proporción | Exige `deliveryType`; sin duplicados; suma ≤ 1 |

- Devuelve **un número**, no un objeto.
- En la respuesta, `deliveryType` se llama `targetDeliveryType`.

---

## 10. Administración de roles

**Fuente:** `src/Web/Endpoints/AdminManagement/ManageRoles.cs`.

### 10.1 Endpoints

| ID | Método | Ruta | Rol | Éxito | Errores |
|---|---|---|---|---|---|
| ROLE-01 | POST | `/api/admin/manage-roles/create-delivery-person` | Admin | 204 | 400, 401, 403 |
| ROLE-02 | POST | `/api/admin/manage-roles/create-operations-supervisor` | Admin | 204 | 400, 401, 403 |
| ROLE-03 | POST | `/api/admin/manage-roles/create-logistics-cordinator` | Admin | 204 | 400, 401, 403 |
| ROLE-04 | POST | `/api/admin/manage-roles/create-delivery-person-full` | Admin | 201 `string` | 400, 401, 403 |
| ROLE-05 | POST | `/api/admin/manage-roles/create-coordinator-full` | Admin | 201 `string` | 400, 401, 403 |
| ROLE-06 | POST | `/api/admin/manage-roles/create-supervisor-full` | Admin | 201 `string` | 400, 401, 403 |
| ROLE-07 | GET | `/api/admin/manage-roles/users` | Admin | 200 | 401, 403 |
| ROLE-08 | GET | `/api/admin/manage-roles/delivery-persons` | Admin/Coord/Sup | 200 | 401, 403 |
| ROLE-09 | GET | `/api/admin/manage-roles/coordinators` | Bearer | 200 | 401 |
| ROLE-10 | GET | `/api/admin/manage-roles/supervisors` | Admin | 200 | 401, 403 |
| ROLE-11 | PUT | `/api/admin/manage-roles/users/{userId}/role` | Admin | 204 | 400, 401, 403, 404 |

### 10.2 Crear perfil para usuario existente

| ID | Body |
|---|---|
| ROLE-01 | `{ "userId": "GUID", "birthDay": "1995-05-20", "fleet": "Flota Centro" }` |
| ROLE-02 | `{ "userId": "GUID", "controlArea": "Centro Habana" }` |
| ROLE-03 | `{ "userId": "GUID", "speciality": "Coordinación urbana" }` |

- El usuario debe existir y no tener ningún rol.
- ROLE-01 valida edad ≥ 18 y `fleet` no vacío.
- ROLE-02 valida `controlArea` no vacío.
- ROLE-03 conserva la errata `speciality` y la ruta `cordinator`.

### 10.3 Crear cuenta + perfil

| ID | Body |
|---|---|
| ROLE-04 | `{ email, password, firstName?, lastName?, birthDay, fleet, distributionCenterIds[] }` |
| ROLE-05 | `{ email, password, firstName?, lastName?, specialty, authorizedCenterIds[] }` |
| ROLE-06 | `{ email, password, firstName?, lastName?, controlArea }` |

- Devuelven `201` con el `userId` como string.
- `Location` apunta al recurso del perfil, aunque no existe un `GET` de ese recurso.
- Email y password son obligatorios; el correo no puede existir.
- ROLE-04 valida edad ≥ 18.
- ROLE-05 usa `specialty`; ROLE-03 usa `speciality`.
- Los centros inválidos producen `400`.

### 10.4 Consultas

**`UserWithRoleDto`**

```json
{
  "id": "GUID",
  "email": "ana@demo.dev",
  "name": "Ana Demo",
  "role": "LogisticsCoordinator",
  "active": true
}
```

**`DeliveryPersonDto`**

```json
{
  "id": "GUID",
  "email": "marco@demo.dev",
  "name": "Marco Demo",
  "dateOfBirth": "1995-05-20",
  "fleet": "Flota Centro"
}
```

**`CoordinatorDto`**

```json
{
  "id": "GUID",
  "email": "ana@demo.dev",
  "name": "Ana Demo",
  "specialty": "Coordinación urbana",
  "authorizedCenterIds": [1]
}
```

**`SupervisorDto`**

```json
{
  "id": "GUID",
  "email": "sofia@demo.dev",
  "name": "Sofía Demo",
  "controlArea": "Centro Habana"
}
```

- `delivery-persons` **no devuelve** `distributionCenterIds` ni nombres de centros.
- `coordinators` es accesible para cualquier autenticado.
- `supervisors` es solo para administrador.

### 10.5 Asignar rol — ROLE-11

```json
{ "role": "OperationsSupervisor" }
```

- `{ "role": "" }` deja al usuario sin rol.
- Elimina todos los roles actuales y asigna el nuevo.
- `400` si el rol no existe en Identity.
- `404` si el usuario no existe.

---

## 11. Centros de distribución

**Fuente:** `src/Web/Endpoints/AdminManagement/DistributionCenters.cs` y `src/Web/Endpoints/DistributionCenters.cs` (`CTR-12`).

> La lectura (`CTR-01`, `CTR-02`) está disponible para `Administrator`, `LogisticsCoordinator` y `OperationsSupervisor`; el resto de operaciones de `/api/admin/distribution-center` requiere `Administrator`. Además, `CTR-12` (`GET /api/distribution-center/get-by-filter`) permite leer centros a cualquier autenticado con alcance a los suyos: todos para el administrador, los autorizados para el coordinador y los asignados para el repartidor; las páginas de Pedidos y Rutas del coordinador usan ese endpoint (`centersApi.listMine`). Ver [R-02](#16-hallazgos-de-integración).

### 11.1 Endpoints

| ID | Método | Ruta | Éxito | Errores |
|---|---|---|---|---|
| CTR-01 | GET | `/api/admin/distribution-center/get-all` | 200 | 401, 403 |
| CTR-02 | GET | `/api/admin/distribution-center/{id}` | 200 | 401, 403, 404 |
| CTR-03 | POST | `/api/admin/distribution-center/create-distribution-center` | 204 | 400, 401, 403 |
| CTR-04 | PUT | `/api/admin/distribution-center/{id}` | 204 | 400, 401, 403, 404, 409 |
| CTR-05 | DELETE | `/api/admin/distribution-center/{id}` | 204 | 401, 403, 404, 409 |
| CTR-06 | POST | `/api/admin/distribution-center/add-covered-zone` | 204 | 400, 401, 403, 404 |
| CTR-07 | DELETE | `/api/admin/distribution-center/remove-covered-zones` | 204 | 400, 401, 403, 404 |
| CTR-08 | POST | `/api/admin/distribution-center/add-logistics-coordinators` | 204 | 400, 401, 403, 404 |
| CTR-09 | DELETE | `/api/admin/distribution-center/remove-logistics-coordinators` | 204 | 400, 401, 403, 404 |
| CTR-10 | POST | `/api/admin/distribution-center/add-delivery-persons` | 204 | 400, 401, 403, 404 |
| CTR-11 | DELETE | `/api/admin/distribution-center/remove-delivery-persons` | 204 | 400, 401, 403, 404 |
| CTR-12 | GET | `/api/distribution-center/get-by-filter` | 200 `DistributionCenterExtendedDto[]` | 400, 401 |

### 11.2 Modelos

**`DistributionCenterReducedDto`**

```json
{
  "id": 1,
  "name": "Centro Habana",
  "logisticsProgram": "Programa urbano",
  "latitude": 23.132,
  "longitude": -82.374,
  "coveredZoneIds": [1, 2, 3]
}
```

**`DistributionCenterExtendedDto`**

```json
{
  "id": 1,
  "name": "Centro Habana",
  "logisticsProgram": "Programa urbano",
  "latitude": 23.132,
  "longitude": -82.374,
  "coveredZones": [1, 2, 3],
  "authorizedCoordinators": ["GUID"],
  "assignedDeliveryPersons": ["GUID"],
  "orders": [1, 2, 3],
  "routes": [10]
}
```

### 11.3 Crear — CTR-03

```json
{
  "name": "Centro Vedado",
  "logisticProgram": "Programa urbano",
  "latitude": 23.128,
  "longitude": -82.389
}
```

- Campo real: `logisticProgram` (**singular**).
- No acepta `coveredZoneIds`: las zonas se añaden después con CTR-06 (`add-covered-zone`).
- Devuelve `200` con el ID del centro creado (`Ok<int>`).
- `latitude` y `longitude` van juntas o ninguna.

### 11.4 Actualizar — CTR-04

```json
{
  "name": "Centro Vedado",
  "logisticsProgram": "Programa urbano actualizado",
  "latitude": 23.128,
  "longitude": -82.389,
  "coveredZoneIds": [1, 2]
}
```

- Campo real: `logisticsProgram` (**plural**).
- `coveredZoneIds` reemplaza la cobertura completa.
- Si se omite o es `null`, se eliminan todas las zonas.
- `409` si otro centro ya usa el nombre.

### 11.5 Asociaciones

| ID | Body |
|---|---|
| CTR-06 | `{ "distributionCenterId": 1, "zoneIds": [2, 3] }` |
| CTR-07 | `{ "distributionCenterId": 1, "zoneIds": [2] }` |
| CTR-08 | `{ "distributionCenterId": 1, "coordinatorIds": ["GUID"] }` |
| CTR-09 | `{ "distributionCenterId": 1, "coordinatorIds": ["GUID"] }` |
| CTR-10 | `{ "distributionCenterId": 1, "deliveryPersonIds": ["GUID"] }` |
| CTR-11 | `{ "distributionCenterId": 1, "deliveryPersonIds": ["GUID"] }` |

- CTR-07, CTR-09 y CTR-11 usan `DELETE` con body; en axios: `{ data: body }`.
- `400` si la asociación ya existe o no existe, según la operación.
- `404` si el centro, la zona, el coordinador o el repartidor no existen.

> **Brecha:** `create` no acepta zonas ni devuelve ID; el frontend envía `logisticsProgram` y `coveredZoneIds`. Ver [R-07](#16-hallazgos-de-integración).

---

## 12. Zonas

**Fuente:** `src/Web/Endpoints/AdminManagement/ZonesManagement.cs`.

> La lectura (`ZONE-01`) está disponible para cualquier usuario autenticado; solo las mutaciones requieren `Administrator`.

### 12.1 Endpoints

| ID | Método | Ruta | Éxito | Errores |
|---|---|---|---|---|
| ZONE-01 | GET | `/api/admin/zones/get-all` | 200 `ZoneDto[]` | 401 |
| ZONE-02 | POST | `/api/admin/zones/create-zone` | 204 | 400, 401, 403 |
| ZONE-03 | PUT | `/api/admin/zones/{zoneId}` | 204 | 400, 401, 403, 404, 409 |
| ZONE-04 | DELETE | `/api/admin/zones/{zoneId}` | 204 | 401, 403, 404, 409 |

### 12.2 Modelo y bodies

```json
{ "id": 1, "name": "Centro" }
```

| ID | Body |
|---|---|
| ZONE-02 | `{ "name": "Centro" }` |
| ZONE-03 | `{ "name": "Centro Histórico" }` |

- `name`: 1–200 caracteres.
- `400` si el nombre está duplicado al crear.
- `409` si el nombre está duplicado al actualizar.
- `409` al eliminar si tiene paradas o está asignada a un centro.
- Todos los endpoints son solo para `Administrator`.

---

## 13. Entregas

**Fuente:** `src/Web/Endpoints/Deliveries.cs` y `src/Application/Deliveries`.

### 13.1 Endpoints

| ID | Método | Ruta | Rol | Éxito | Errores |
|---|---|---|---|---|---|
| DEL-01 | GET | `/api/delivery/routes` | Repartidor | 200 `AssignedRoute[]` | 401, 403 |
| DEL-02 | POST | `/api/delivery/routes/{routeId}/stops/{orderId}` | Repartidor | 200 `AssignedStop` | 400, 401, 403, 404, 409 |
| DEL-03 | GET | `/api/delivery/reports/by-center` | Admin/Coord/Sup/Repartidor | 200 `DeliveryCenterReport[]` | 401, 403 |
| DEL-04 | POST | `/api/delivery/availability` | Repartidor | 200 | 400, 401, 403 |

**`DEL-04`** guarda la disponibilidad del repartidor (y opcionalmente el estado de la parada que atiende) como estado operativo transitorio: el cambio viaja por el outbox y se aplica de forma atómica e idempotente al almacén (issue #19, ver `docs/estado-operativo-redis-outbox.md`). Body: `{ "isAvailable": true, "longitude": -82.36, "latitude": 23.13, "stopId": 7, "routeId": 2, "stopStatus": "InProgress" }`; `routeId` y `stopStatus` son obligatorios si se envía `stopId`.

### 13.2 Modelos

**`AssignedRoute`**

```json
{
  "routeId": 10,
  "scheduledDate": "2026-11-26",
  "centerName": "Centro Habana",
  "stops": [
    {
      "orderId": 1,
      "description": "Paquete de repuestos",
      "address": "Calle 23 #456",
      "zoneName": "Centro",
      "priority": "Urgent",
      "deadlineAt": "2026-11-27T18:00:00+00:00",
      "result": "Pending",
      "observations": null,
      "deliveredAt": null,
      "onTime": null
    }
  ]
}
```

**`DeliveryCenterReport`**

```json
{
  "distributionCenterId": 1,
  "centerName": "Centro Habana",
  "approvedRoutes": 2,
  "totalStops": 12,
  "successfulDeliveries": 8,
  "onTimeDeliveries": 7,
  "failedDeliveries": 1,
  "pendingDeliveries": 3
}
```

### 13.3 Registrar entrega — DEL-02

```json
{
  "result": "Failed",
  "deliveredAt": "2026-11-26T15:30:00+00:00",
  "observations": "El cliente no estaba en el domicilio."
}
```

- `result`: `Successful` o `Failed`.
- `observations` es obligatorio cuando `result` es `Failed`.
- `404` si la ruta no existe o el pedido no pertenece a la ruta.
- `409` si la entrega ya fue registrada.
- `deliveredAt` es opcional; si no se envía, se usa la hora actual. No puede ser futura ni anterior al día programado de la ruta o a su aprobación.
- `403` si la ruta es de otro repartidor.
- `400` si la ruta no está aprobada, si la fecha no es válida o si el pedido tiene una solicitud de reprogramación (solo admite un intento fallido anterior a la solicitud, y ninguno si ya está resuelta).
- Una entrega exitosa deja el pedido en `Delivered`. Con una fallida sigue en `InRoute` hasta que el coordinador resuelva la reprogramación.
- El path usa `stops`, pero el segundo ID es `orderId`.

### 13.4 Notas

- DEL-01 solo devuelve rutas **aprobadas por la última revisión** y asignadas al repartidor.
- `result` es `Pending` si no hay registro; en caso contrario, `Successful` o `Failed`.
- Una parada con varios pedidos aparece como varias entradas.
- `onTime` se calcula en la consulta: entrega exitosa y `deliveredAt` no posterior a `deadlineAt`.
- DEL-03 solo considera rutas aprobadas.
- `totalStops` en realidad cuenta **pedidos**, no paradas.
- DEL-03 se filtra por rol: administrador y supervisor ven todos los centros, el coordinador los centros donde está autorizado y el repartidor solo sus rutas.

---

## 14. Reprogramaciones

**Fuente:** `src/Web/Endpoints/Reschedulings.cs` y `src/Application/Reschedulings`.

### 14.1 Endpoints

| ID | Método | Ruta | Rol | Éxito | Errores |
|---|---|---|---|---|---|
| RESCH-01 | GET | `/api/reschedulings` | Bearer | 200 `Rescheduling[]` | 401 |
| RESCH-02 | POST | `/api/reschedulings` | Repartidor | 201 `Rescheduling` | 400, 401, 403, 404, 409 |
| RESCH-03 | POST | `/api/reschedulings/{id}/resolve` | Coordinador | 200 `Rescheduling` | 400, 401, 403, 404, 409 |

### 14.2 Modelo

```json
{
  "id": 1,
  "routeId": 10,
  "orderId": 1,
  "orderDescription": "Paquete de repuestos",
  "reason": "El cliente no estaba.",
  "requestDate": "2026-11-25T15:30:00-05:00",
  "status": "Pending",
  "manualResult": null,
  "resolutionDate": null,
  "resolverCoordinatorId": "GUID",
  "resolverCoordinatorName": "Ana Demo"
}
```

### 14.3 Crear — RESCH-02

```json
{
  "routeId": 10,
  "orderId": 1,
  "reason": "El cliente no estaba.",
  "resolverCoordinatorId": "GUID"
}
```

- `reason` y `resolverCoordinatorId` son obligatorios.
- La ruta debe estar aprobada; `403` si es de otro repartidor y `404` si el pedido no pertenece a ella.
- El coordinador debe estar autorizado en el centro de la ruta.
- Se puede solicitar antes de la entrega o después de una fallida, pero no si el pedido ya fue entregado.
- `409` si ya existe una solicitud para ese pedido en esa ruta.
- El estado inicial es `Pending`.

### 14.4 Resolver — RESCH-03

```json
{ "manualResult": "Rescheduled" }
```

- Valores: `Reassigned`, `Rescheduled`, `ReturnedToWarehouse`.
- `403` si el coordinador no es el asignado y `409` si ya está resuelta.
- `Reassigned` y `Rescheduled` dejan el pedido en `Pending`, disponible para otra ruta aunque haya pasado su hora límite. `ReturnedToWarehouse` lo deja en `Returned`.
- El pedido conserva su registro en la ruta anterior, pero ya no se puede entregar en ella.

### 14.5 Notas

- RESCH-01 se filtra por rol: el repartidor ve las de sus rutas, el coordinador las que tiene asignadas, y el administrador y el supervisor todas.
- El estado `InProgress` existe, pero ningún endpoint lo asigna.

---

## 15. Capacidades esperadas por el frontend

| ID | Capacidad esperada | Estado | Forma esperada por el frontend |
|---|---|---|---|
| DASH-01 | `GET /api/dashboard/summary` | **Implementado** | `{ totalOrders, activeRoutes, pendingDeliveries, completedDeliveries, generatedAt }` |
| REP-01 | `GET /api/reports/{reportId}` | **Implementado**: 6 de 6 reportes | `{ id, title, description, columns[], rows[] }` |
| ORD-04 | `PATCH /api/Orders/{id}/classification` | **Implementado** | `200 OrderResponse` |

### 15.1 Dashboard — DASH-01

```json
{
  "totalOrders": 0,
  "activeRoutes": 0,
  "pendingDeliveries": 0,
  "completedDeliveries": 0,
  "generatedAt": "2026-11-25T15:30:00Z"
}
```

**Fuente:** `src/Web/Endpoints/Dashboard.cs` y `src/Application/Dashboard/Queries/GetDashboardSummary`. **Rol:** Admin, Supervisor, Coordinador y Repartidor.

| Campo | Significado |
|---|---|
| `totalOrders` | Pedidos de los centros que ve el usuario: todos (Admin/Supervisor), los que tiene autorizados (Coordinador) o los que tiene asignados (Repartidor) |
| `activeRoutes` | Rutas cuya última revisión aprobó, entre las visibles para el usuario (misma regla `RouteStatusRules` que el reporte por centro) |
| `pendingDeliveries` | Pedidos de esas rutas sin `DeliveryRecord` |
| `completedDeliveries` | Pedidos de esas rutas con `DeliveryRecord.Result == Successful` |
| `generatedAt` | Instante del cálculo, en UTC |

Un pedido que aparece en varias rutas se cuenta una vez por cada ruta, igual que en el reporte por centro. Un intento fallido no es pendiente ni completado. Ningún valor se inventa: todo se calcula sobre datos reales.

### 15.2 Reportes — REP-01

**Fuente:** `src/Web/Endpoints/Reports.cs` y `src/Application/Reports`. **Rol:** Admin/Coord/Sup. El coordinador solo ve los centros donde está autorizado.

| Identificador | Demanda | Estado |
|---|---|---|
| `generated-routes` | RI-01 | Implementado |
| `managed-orders` | RI-02 | Implementado |
| `validated-routes` | RI-03 | Implementado |
| `delivery-performance` | RI-04 | Implementado |
| `center-comparison` | RI-05 | Implementado |
| `priority-correlation` | RI-06 | Implementado |

Un identificador desconocido devuelve `404`.

Parámetros de la URL, todos opcionales:

| Parámetro | Tipo | Se aplica a | Notas |
|---|---|---|---|
| `distributionCenterId` | int | Todos | |
| `from`, `to` | fecha `yyyy-MM-dd` | Todos | En UTC, ambos días incluidos. Fecha de creación de la ruta (RI-01 y RI-05) o de la revisión (RI-03); fecha programada de la ruta en RI-02, RI-04 y RI-06 |
| `routeId` | int | `managed-orders`, `delivery-performance` | |
| `supervisorId` | string (GUID) | `validated-routes` | |
| `onlyApproved` | bool | `validated-routes` | |
| `sortBy`, `sortDescending` | string, bool | Todos | Nombre de una columna; `400` si no existe |
| `pageNumber`, `pageSize` | int | Todos | Sin `pageSize` se devuelven todas las filas; máximo 500 |

Columnas de los dos reportes nuevos:

- `center-comparison` (RI-05): `Centro`, `Zona`, `Prioridad`, `Pedidos`, `% de pedidos del centro`, `Rutas generadas`, `Parámetros cumplidos`, `Parámetros evaluados`, `% de cumplimiento`. Una fila por centro, zona y prioridad de los pedidos de sus rutas generadas (en cualquier estado, como RI-01). Las columnas de rutas y de parámetros son del centro y se repiten en cada fila. El reparto se hace por resto mayor: cada grupo se redondea a una décima y las décimas sobrantes van a los grupos con mayor resto, así que el porcentaje de pedidos suma exactamente 100 por centro aunque haya tres o más grupos. El de cumplimiento usa el mismo evaluador de parámetros que el generador de rutas.
- `priority-correlation` (RI-06): `Centro`, `Análisis`, `Repartidor`, `Prioridad`, `Pedido`, `Coordinador`, `Intentos (A)`, `Incumplimientos (I)`, `Tasa I/A (%)`, `Tasa a tiempo (%)`, `Promedio de la flota (%)`, `Coeficiente de Spearman`, `Nota`. Apila tres análisis: los diez pedidos con mayor tasa de incumplimiento (I/A, desempate por más incumplimientos; solo entran pedidos con al menos un incumplimiento, porque uno que nunca se entregó no tiene tasa que ordenar), cada repartidor con reprogramaciones frente al promedio de su flota y la correlación de Spearman entre prioridad (Baja 1, Media 2, Urgente 3) y tasa a tiempo por centro. Cuando no hay varianza el coeficiente queda vacío con la nota correspondiente, en vez de devolver un error.

```json
{
  "id": "validated-routes",
  "title": "Rutas validadas por revisor",
  "description": "Historial de revisiones de los supervisores...",
  "columns": ["Supervisor", "Ruta", "Centro", "Fecha de validación (UTC)", "Decisión", "Observaciones"],
  "rows": [
    {
      "Supervisor": "Sofía Demo",
      "Ruta": 1,
      "Centro": "Centro Habana",
      "Fecha de validación (UTC)": "2026-12-03 14:46",
      "Decisión": "Aprobada",
      "Observaciones": "Criterios cumplidos"
    }
  ],
  "totalRows": 1
}
```

- `generated-routes` tiene una fila por cada parámetro aplicado a la ruta, en cualquier estado.
- `validated-routes` tiene una fila por revisión, de la más antigua a la más reciente.
- `managed-orders` tiene una fila por pedido con la cantidad de rutas finales en las que aparece. Va por centro, zona y prioridad (primero las urgentes) y, dentro de cada grupo, de mayor a menor.
- `delivery-performance` tiene una fila por repartidor y prioridad: pedidos asignados, entregados a tiempo y la tasa en porcentaje. Un pedido sin registro de entrega cuenta como no entregado a tiempo, aunque la ruta todavía no haya terminado. Si el repartidor trabaja en varios centros, la columna «Centro» los lista separados por comas.
- Una ruta es final si su última revisión la aprobó.
- Para añadir un reporte se implementa `IReport` y se registra en `src/Application/DependencyInjection.cs`.

### 15.3 Clasificación — ORD-04

Implementado el 2026-12-07 como `PATCH /api/Orders/{id}/classification`; contrato en [§6.5](#65-reclasificar-pedido--ord-04). Cambia prioridad, tipo de entrega y parada de destino (de la que se deriva la zona), solo para el coordinador que ingresó el pedido y solo mientras está `Pending`. El frontend todavía no lo consume: el issue `#35 [FE] 2.4` sigue abierto.

---

## 16. Hallazgos de integración

### Severidad

| Nivel | Criterio |
|---|---|
| **Alta** | Bloquea un flujo principal o puede producir datos incorrectos |
| **Media** | Requiere una solución temporal o afecta seguridad/UX de forma relevante |
| **Baja** | Nomenclatura, documentación o alcance secundario |

| ID | Severidad | Hallazgo | Evidencia | Acción |
|---|---|---|---|---|
| R-01 | Alta | Clasificación de pedidos no existía (dashboard y reportes implementados) | `src/Web/Endpoints` | **Resuelto (2026-12-07):** `PATCH /api/Orders/{id}/classification` |
| R-02 | Alta | ~~Coordinador no puede leer centros/zonas~~ **Resuelto** | `DistributionCenters.cs`, `ZonesManagement.cs` | Lectura de `CTR-01`/`CTR-02` ampliada a coordinador y supervisor; `CTR-12` y `ZONE-01` abiertos a usuarios autenticados (2026-12-09); el frontend usa `CTR-12` en Pedidos y Rutas |
| R-03 | Alta | ~~`RouteDto` no incluye estado de revisión~~ **Resuelto** | `RouteDto.cs` | Expone `status` (`RouteStatus` derivado de la última revisión) |
| R-04 | Alta | Lista de pedidos y creación no coinciden | `Orders.cs` vs `orders.api.ts` | Adaptar el cliente a array + cabeceras y a `OrderResponse` |
| R-05 | Baja | El contrato de revisión conserva la errata `balanceCritertiaId` | `AddReview.cs` | Frontend alineado al campo real (2026-12-02); corregir alias en backend solo si se acuerda |
| R-06 | Media | Paradas devuelven `204` | `Stops.cs` | Cambiar el cliente a `Promise<void>` |
| R-07 | Media | Crear centro no acepta zonas ni devuelve ID | `Create.cs` | Alta en dos pasos o cambio de backend |
| R-08 | Media | ~~Filtro `supervisorId` no tiene efecto~~ **Resuelto** | `GetRouteByFilter.cs` | El filtro ya reasigna `query`; cubierto con test de regresión (2026-12-09) |
| R-09 | Baja | `totalStops` del reporte por centro cuenta pedidos | `GetDeliveryReportsByCenter.cs` | El alcance por coordinador ya está resuelto; queda corregir etiqueta o semántica de `totalStops` |
| R-10 | Baja | El estado `InProgress` no se usa | `ReschedulingStatus.cs` | El nombre real del coordinador ya se resuelve; acordar si `InProgress` se necesita |
| R-11 | Media | ~~Repartidores sin centros asignados en la lista~~ **Resuelto** | `ManageRoles.cs` | `DeliveryPersonDto` expone `distributionCenterIds` (2026-12-09) |
| R-12 | Media | Registro asigna coordinador; reenvío 2FA es no-op | `Auth.cs` | Acordar comportamiento |
| R-13 | Media | ~~Refresh en memoria, sin cookie `httpOnly`, sin `429`~~ **Resuelto** | `RefreshTokenStore.cs`, `Auth.cs`, `AuthRateLimiting.cs` | Refresh persistido y hasheado en SQL Server con rotación y detección de reutilización; cookie `httpOnly`; rate limiting `429`; 2FA demo (2026-12-10). Ver `docs/seguridad-auth.md` |
| R-14 | Baja | CORS abierto a cualquier origen | `Program.cs` | Restringir en producción |
| R-15 | Baja | Filtro de rutas visible para cualquier rol y sin paginación | `Routes.cs` | Revisar alcance |
| R-16 | Baja | Erratas de contrato | `balanceCritertiaId`, `logisticProgram`, `cordinator`, `speciality`, `logisticCoordiantorId` | Documentar o corregir |
| R-17 | Baja | Token de recuperación en logs y respuesta de desarrollo | `Auth.cs` | Aceptar solo en Development |
| R-18 | Baja | Navegación muestra acciones que terminan en `403` | `navConfig` y guards | Alinear UI con roles |

### 16.1 Decisiones pendientes

1. ~~¿El coordinador podrá leer centros y zonas?~~ Resuelto: lectura de centros habilitada a coordinador y supervisor (`CTR-01`/`CTR-02`); zonas ya era legible por autenticados.
2. ¿Se añadirá `reviewState`/`latestReview` a `RouteDto`?
3. ¿Se corrige `balanceCritertiaId` o se acepta `newBalanceCriterionId`?
4. ¿Quién puede listar pedidos y generar rutas?
5. ~~¿Se implementa la clasificación de pedidos?~~ Resuelto: implementada como `PATCH /api/Orders/{id}/classification`.
6. ~~¿El refresh token pasará a cookie `httpOnly`?~~ Resuelto: se emite también como cookie `httpOnly` (`Path=/api/auth`), manteniendo el cuerpo para clientes sin cookies.
7. ~~¿Se implementarán `429` y bloqueo de cuenta?~~ `429` implementado por IP en los endpoints de credenciales; el bloqueo de cuenta sigue pendiente.
8. ~~¿Se habilitará 2FA para un usuario demo?~~ Resuelto: `sofia@demo.dev` arranca con 2FA y una clave de autenticador documentada.

---

## 17. Trazabilidad

| Grupo | Fuente backend | Cliente frontend | Estado |
|---|---|---|---|
| Auth | `src/Web/Endpoints/Auth.cs` | `src/api/auth.api.ts` | Implementado; revisar 2FA y refresh |
| Pedidos | `src/Web/Endpoints/Orders.cs` | `src/api/orders.api.ts` | Parcial; clasificación implementada (R-04 sigue pendiente en el cliente) |
| Paradas | `src/Web/Endpoints/Stops.cs` | `src/api/stops.api.ts` | Parcial |
| Rutas | `src/Web/Endpoints/Routes.cs` | `src/api/routes.api.ts` | Parcial |
| Criterios | `src/Web/Endpoints/BalanceCriteria.cs` | `src/api/balance-criteria.api.ts` | Implementado |
| Admin roles | `src/Web/Endpoints/AdminManagement/ManageRoles.cs` | `src/api/actors.api.ts`, `src/api/admin.api.ts` | Implementado; faltan centros en repartidores |
| Centros | `src/Web/Endpoints/AdminManagement/DistributionCenters.cs` | `src/api/centers.api.ts` | Parcial; solo admin |
| Zonas | `src/Web/Endpoints/AdminManagement/ZonesManagement.cs` | `src/api/centers.api.ts` | Parcial; solo admin |
| Entregas | `src/Web/Endpoints/Deliveries.cs` | `src/api/deliveries.api.ts` | Implementado; revisar reporte |
| Reprogramaciones | `src/Web/Endpoints/Reschedulings.cs` | `src/api/reschedulings.api.ts` | Implementado |
| Dashboard | `src/Web/Endpoints/Dashboard.cs` | `src/api/dashboard.api.ts` | Implementado; `capabilities.dashboardSummary` sigue en `false` |
| Reportes | `src/Web/Endpoints/Reports.cs` | `src/api/reports.api.ts` | Implementado: 6 de 6 reportes; `capabilities.reports` sigue en `false` |

---

## 18. Usuarios y datos demo

### 18.1 Usuarios seed

| Correo | Contraseña | Rol | Notas |
|---|---|---|---|
| `carlos@demo.dev` | `Password123!` | `Administrator` | Administrador total |
| `ana@demo.dev` | `Password123!` | `LogisticsCoordinator` | Coordinadora del Centro Habana |
| `sofia@demo.dev` | `Password123!` | `OperationsSupervisor` | Supervisora de Centro Habana; **2FA habilitado** (clave `JBSWY3DPEHPK3PXP`) |
| `marco@demo.dev` | `Password123!` | `DeliveryPerson` | Repartidor de Flota Centro |
| `administrator@localhost` | `Administrator1!` | `Administrator` | Usuario de plantilla |

`sofia@demo.dev` tiene el segundo factor activado para probar el flujo 2FA: el login devuelve `requiresTwoFactor` + `challengeToken` y hay que enviar un código TOTP de 6 dígitos. La clave del autenticador es `JBSWY3DPEHPK3PXP` (se introduce a mano en cualquier app de autenticación, o se genera el código con `oathtool --totp -b JBSWY3DPEHPK3PXP`). El resto de usuarios demo entra sin segundo factor.

### 18.2 Datos demo

- Zonas: `Centro`, `Vedado`, `Plaza`.
- Centro: `Centro Habana`, cubre las tres zonas.
- Paradas: `Calle 23 #456`, `Avenida 5ta #120`, `Calle 12 #78`.
- Pedidos: 3, uno por parada.
- Criterio: `Equilibrio base`.

Los datos se crean al arrancar el backend en Development (`ApplicationDbContextInitialiser.SeedDemoDataAsync`).

---

## 19. Endpoints de plantilla excluidos

Estos grupos siguen en el backend como restos de la plantilla y **no forman parte del producto**:

- `/api/TodoItems`
- `/api/TodoLists`
- `/api/WeatherForecasts`

No deben usarse desde el frontend ni documentarse como funcionalidad de Smart Routes. Su eliminación corresponde a una tarea de limpieza del backend.

---

## 20. Historial de revisiones

| Versión | Fecha | Cambio |
|---|---|---|
| 1.0 | 2026-11-25 | Contrato inicial verificado contra `develop@2831109` |
