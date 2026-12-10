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

El usuario demo `sofia@demo.dev` (supervisora) arranca con el segundo factor activado y una clave de autenticador fija y documentada en el README, para poder generar el código TOTP sin escanear un QR. El inicio de sesión devuelve `requiresTwoFactor` y `challengeToken`, y `POST /api/auth/2fa/verify` canjea el código por los tokens.
