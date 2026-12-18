# Testing — Frontend Smart Routes

Tasklist de pruebas por módulo. Marcar [x] al completar cada prueba y anotar fecha/PR.

## Cómo ejecutar

```bash
npm test         # Vitest + Testing Library (todas las pruebas)
npm run test:watch  # modo watch
npm run lint    # oxlint (0 errores requerido)
npm run build   # tsc -b + vite build (requerido antes de PR)
```

## Estado actual: 166 pruebas pasando, 36 archivos de prueba, lint sin errores (con advertencias), build OK — verificado 12/12/2026

## 1. Autenticación y sesión — COMPLETADO

- [x] Completada: 02/12/2026. `src/pages/auth/LoginPage.test.tsx` (5 pruebas), `src/pages/auth/TwoFactorPage.test.tsx` (5 pruebas), `src/pages/auth/ForgotPasswordPage.test.tsx` (3 pruebas), `src/pages/auth/ResetPasswordPage.test.tsx` (3 pruebas), `src/features/auth/AuthProvider.test.tsx` (5 pruebas). Handlers de auth en `src/test/handlers/auth.ts`.
- [x] LoginPage: login exitoso con credenciales válidas
- [x] LoginPage: credenciales inválidas (401) → mensaje de error
- [x] LoginPage: opción "recordarme" persiste la sesión
- [x] TwoFactorPage: verificación OTP de 6 dígitos
- [x] TwoFactorPage: reenvío de código
- [x] TwoFactorPage: código inválido → error
- [x] TwoFactorPage: validación de exactamente 6 dígitos
- [x] TwoFactorPage: auto-avance, pegado y retroceso de código
- [x] ForgotPasswordPage: solicitud de token (200 genérico, no revela si el correo existe)
- [x] ForgotPasswordPage: validación de correo obligatorio
- [x] ResetPasswordPage: restablecimiento con token válido
- [x] ResetPasswordPage: validación de contraseñas coinciden
- [x] ResetPasswordPage: token expirado → error
- [x] AuthProvider: restauración de sesión (/auth/me) al recargar
- [x] AuthProvider: logout() limpia tokenStore, queryCache y redirige a /login
- [x] AuthProvider: evento auth:session-expired cierra sesión y redirige
- [x] Rotación de refresh token: renovación exitosa actualiza el par; fallo limpia sesión y dispara logout

## 2. Pedidos — PARCIAL

- [x] ordersApi.list: devuelve OrdersPage desde array + cabeceras (X-Total-Count, X-Page-Number, X-Page-Size)
- [x] ordersApi.list: valores por defecto cuando faltan cabeceras
- [x] ordersApi.create: devuelve Order (no number)
- [x] Pedidos: conflicto 409 (pedido duplicado) → error de campo
- [x] PedidosPage: registrar pedido y mostrarlo en tabla
- [x] PedidosPage: validar campos obligatorios antes de enviar
- [x] Pedidos: filtros por zona/tipo/prioridad/estado y búsqueda por descripción/zona/dirección
- [x] Pedidos: creación con stopId existente
- [x] Pedidos: creación con stop nuevo (dirección + zona)
- [x] Pedidos: paginación anterior/siguiente y extremos (respuesta paginada)
- [x] Pedidos: búsqueda por descripción / zona / dirección

## 3. Rutas — PARCIAL

- [x] RutasPage: exigir observación antes de rechazar una ruta con estado real Pending
- [x] RutasPage: rechazar ruta con observación y actualizar estado
- [x] RutasPage: aprobar ruta pendiente
- [x] routesApi.list: filtros de estado, centro, repartidor, fecha y criterio
- [x] routesApi.generate: formulario válido → ruta generada
- [x] routesApi.generate: campos obligatorios → error 400
- [x] routesApi.addReview: payload con `balanceCritertiaId` según el contrato vigente
- [x] routesApi.getMap: ruta con coordenadas y trazo estimado
- [x] routesApi.getMap: ruta sin paradas → respuesta vacía
- [x] routesApi.getMap: ruta sin coordenadas → datos ausentes para centro por defecto
- [x] Panel de revisión solo visible si `reviewState === Pending`; backend aún no expone el campo
- [x] Badge de estado por fila: muestra estado real o `—`, nunca el filtro

## 4. Paradas — COMPLETADO

- [x] stopsApi.list: todas las paradas
- [x] stopsApi.list: filtradas por zoneId
- [x] stopsApi.create: 204 sin cuerpo (Promise<void>)
- [x] stopsApi.update: 204 sin cuerpo (Promise<void>)
- [x] stopsApi.remove: eliminación exitosa
- [x] Paradas: dirección duplicada en misma zona → 400
- [x] Paradas: zona inexistente → 404
- [x] ParadasPage: registrar parada y mostrarla en tabla

## 5. Centros y zonas — PARCIAL

- [x] CentrosPage: mostrar formulario de nuevo centro y listar centros
- [x] CentrosPage: validar nombre obligatorio
- [x] centersApi.create: crea el centro y asocia las zonas con `add-covered-zone` (vía en dos pasos acordada con backend)
- [x] centersApi.update: envía actualización de centro
- [x] centersApi.remove: envía eliminación de centro
- [x] centersApi.listZones: listar zonas (endpoint solo-admin)
- [x] centersApi.createZone / updateZone / removeZone: envía operaciones CRUD
- [x] 403 si usuario no es administrador (guard y estado Unauthorized)

## 6. Reportes y Dashboard — PARCIAL

- [x] GET /dashboard/summary: estado "Pendiente de backend" cuando flag = false
- [x] GET /reports/{reportId}: estado "Pendiente de backend"
- [x] Reporte real de entregas por centro (/delivery/reports/by-center)
- [x] GET /dashboard/summary: KPIs cuando la capacidad está habilitada (MSW de prueba; endpoint productivo disponible)
- [x] Reportes: vista tabla y gráfico (página y componente probados con datos MSW)
- [x] Reportes: gráfico accesible y exportación PDF de contenido
- [x] Reportes: filtros frontend por centro, zona y prioridad (datos MSW; endpoint productivo disponible)

## 7. Reprogramaciones — PARCIAL

- [x] reschedulingsApi.list: listar solicitudes
- [x] reschedulingsApi.create: crear solicitud (ruta, pedido, coordinador, motivo)
- [x] ReschedulingsPage: validar que se requiera motivo
- [x] reschedulingsApi.resolve: reasignar / reprogramar / devolver al almacén
- [x] Botones de resolución visibles solo al coordinador asignado; error de resolución probado
- [x] Reprogramaciones: lista vacía manejada sin error

## 8. Perfil — PARCIAL

- [x] authApi.changePassword: valida campos obligatorios
- [x] authApi.changePassword: éxito → limpia tokens y redirige a /login
- [x] authApi.changePassword: contraseña actual incorrecta (400) → error de campo
- [x] authApi.changePassword: nueva igual a actual → error de validación Zod
- [x] No queda sesión zombie tras cambio de contraseña (logout de sesión cubierto)

## 9. Administración — PARCIAL

- [x] adminApi.listUsers: gestión de roles (/admin)
- [x] adminApi.listDeliveryPersons: listar repartidores y mostrar registros recibidos
- [x] adminApi.listCoordinators: listar coordinadores y mostrar registros recibidos
- [x] adminApi.listSupervisors: listar supervisores y mostrar registros recibidos

## 10. Errores y estados (por mutación)

- [x] 400: errores de campo con applyApiErrors (stops, orders)
- [x] 404: recurso no existe → mensaje claro (stops)
- [x] 401: refresh automático, luego logout si falla
- [x] 403: componente Unauthorized ("No tienes permiso para ver esta sección")
- [x] 409: conflicto de negocio → mensaje claro (orders)
- [x] 429: rate limiting implementado en backend; el interceptor muestra el mensaje del `ProblemDetails`
- [x] Error de red: interceptor muestra mensaje específico de sin conexión
- [x] Estados de carga, vacío y botones deshabilitados en todas las páginas (implementados en vistas principales: spinner/texto "Cargando…", EmptyState/texto "No hay datos", QueryErrorState con botón "Reintentar", botones deshabilitados durante isPending)
- [x] Ningún catch silencioso sin explicación al usuario; mutaciones revisadas usan onError/feedback visible
- [x] Entregas: diálogo de incidencia accesible con foco atrapado, Escape y restauración probados

## 11. Integración (handlers MSW) — COMPLETADO

- [x] src/test/handlers/ refleja docs/endpoints.md
- [x] Sin imports de src/mocks en ninguna prueba
- [x] Handlers para: auth, pedidos, paradas, rutas, centros, zonas, criterios, repartidores, dashboard, reportes, reprogramaciones, entregas

## Criterio de "hecho cuando"

- [x] npm test pasa (todas las pruebas verdes)
- [x] npm run lint pasa con 0 errores
- [x] npm run build pasa (TypeScript + Vite)
- [x] Páginas principales modificadas tienen pruebas de integración MSW (incluye AppShell, CriteriosPage y altas/listas administrativas)
- [ ] Cada mutación cubre 400/401/403/404/409 y error de red *(deuda registrada: hay cobertura por casos, no matriz completa por mutación)*
