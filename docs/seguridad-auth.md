# Seguridad de la sesión: refresh tokens, cookie httpOnly, rate limiting y 2FA (R-13)

Hallazgo R-13 de `docs/endpoints.md` / `frontend/Tasks_Folder/backend.md`. Este documento recoge la evaluación y lo implementado.

## Refresh tokens: persistencia frente a memoria

El almacén anterior era un diccionario en memoria del proceso (`RefreshTokenStore`):

- Las sesiones se perdían al reiniciar la API y no funcionaban con más de una instancia.
- No quedaba rastro para revocar una sesión concreta ni todas a la vez.
- Un token robado era válido hasta caducar.

**Decisión: persistirlos en SQL Server** (`RefreshTokens`, migración `PersistentRefreshTokens`).

| Aspecto | Implementación |
|---|---|
| Almacenamiento | Solo el hash SHA-256 del token; una filtración de la tabla no permite suplantar a nadie. |
| Rotación | Cada canje revoca la fila y emite un token nuevo. |
| Reutilización | Canjear un token ya revocado se interpreta como robo y revoca todas las sesiones del usuario. |
| Revocación | Logout (una sesión o todas) y cambio de contraseña (todas) son inmediatos. |
| Limpieza | Al emitir un token se borran los caducados del usuario; no hace falta un proceso de fondo. |

Las pruebas de `RefreshTokenStoreTests` usan siempre instancias distintas del almacén (un scope nuevo por operación), lo que demuestra que el estado vive en la base y no en el proceso.

## Cookie httpOnly

El refresh token viaja también en una cookie `refreshToken`:

- `HttpOnly`: JavaScript no puede leerla, así que un XSS no puede robar la sesión.
- `Path=/api/auth`: solo la envían los endpoints de autenticación.
- `SameSite=Lax` y `Secure` cuando la petición es HTTPS.
- `POST /api/auth/refresh` y `POST /api/auth/logout` aceptan la cookie o el token del cuerpo (compatibilidad con el frontend actual, que aún lo guarda en `localStorage`).
- Logout y cambio de contraseña borran la cookie.

El frontend puede adoptar la cookie con `withCredentials` y dejar de guardar el refresh token en `localStorage` (tarea 25 de `frontend/Tasks_Folder/tasklist.md`). El CORS pasa de cualquier origen a los orígenes configurados en `Cors:AllowedOrigins`, porque una cookie con credenciales no admite `AllowAnyOrigin`.

## Rate limiting (429)

`AddAuthRateLimiting` registra un limitador de ventana fija por IP:

- `login`: 5 intentos por minuto (`RateLimiting:LoginPermitLimit`).
- `2fa/verify`, `2fa/resend`, `forgot` y `reset`: 20 por minuto (`AuthPermitLimit`).
- Al superarse responde `429 Too Many Requests` con `ProblemDetails`.

La partición es por IP porque el cuerpo de la petición aún no se ha leído cuando se aplica el límite; el límite frena el tanteo de contraseñas y de códigos 2FA.

## 2FA para la demo

El usuario demo `sofia@demo.dev` (supervisora) arranca con el segundo factor activado y una clave de autenticador fija y documentada en el README, para poder generar el código TOTP sin escanear un QR. El inicio de sesión devuelve `requiresTwoFactor`, `challengeToken` y `channel="totp"`, y `POST /api/auth/2fa/verify` canjea el código por los tokens.

Las cuentas creadas desde el registro y el administrador real (`admin@smartroutes.dev`) usan segundo factor por código de un solo uso: el login responde con el canal (`email`, `sms` o `local`), el destino enmascarado y, en local, `devCode`; `POST /api/auth/2fa/verify` canjea el código. Una cuenta que nunca ha iniciado sesión (por ejemplo, una creada por un administrador) también pide el código en su primer login, aunque no tenga segundo factor configurado: `LastLoginAt` queda vacío hasta el primer inicio correcto y el código demuestra que quien entra controla el correo o el teléfono de la cuenta. Los códigos de registro, login y recuperación se persisten en `VerificationCodes` (hash SHA-256, 10 minutos, 5 intentos) y se consumen al primer uso, de modo que sobreviven a un reinicio del servidor pero no se pueden reutilizar.

## Entrega de códigos: correo, SMS o local

`ResolveDelivery` elige el canal en cada envío:

1. **Correo SMTP** si `Email:Provider=Smtp` y hay `UserName`/`Password` (Gmail usa una contraseña de aplicación, nunca la contraseña normal de la cuenta).
2. **SMS con Twilio** si `Sms:Provider=Twilio` y hay credenciales.
3. **Modo local**: no se envía nada ni cuesta dinero; el código va al log del backend y, en Development/Testing, se devuelve como `devCode` para mostrarlo en pantalla.

Las credenciales se guardan con user-secrets (`dotnet user-secrets set ... --project src/Web`), nunca en `appsettings.json`.

La recuperación de contraseña conserva el token de Identity (`/reset-password?token=...`) y añade un código de un solo uso; `POST /api/auth/reset` acepta cualquiera de los dos.
