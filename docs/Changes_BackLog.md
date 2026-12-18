# Changes Backlog

Pendientes vivos del proyecto tras la revisión de cierre del 12/12/2026. La lista de
tareas completadas vive en `frontend/Tasks_Folder/tasklist.md`.

## Decisiones de producto pendientes

- **Clasificación de pedidos**: el endpoint `PATCH /api/Orders/{id}/classification` existe y
  `orders.api.ts` lo expone, pero la UI no muestra la acción. Decidir si se vuelve a exponer.
- **R-05**: renombrar `balanceCritertiaId` en el contrato (limpieza opcional; el frontend envía
  el nombre real).
- **R-09**: semántica de `totalStops` (cuenta pedidos) y alcance del reporte por centro.
- **R-10**: transición `InProgress` de reprogramaciones y nombre real del coordinador.

## Deuda técnica

- Matriz de errores por mutación (400/401/403/404/409/red) en las pruebas.
- Lighthouse en páginas autenticadas y presupuesto de tamaño de bundle en CI.
- Auditoría de accesibilidad automatizada (axe) y verificación con lector de pantalla.
- Regresión visual de las capturas E2E (hoy se generan pero no se comparan).
- E2E de negocio solo en Chromium; Firefox cubre smoke/responsive.

## Riesgos aceptados

- Access token en `localStorage` (riesgo XSS documentado); refresh token en cookie `httpOnly`.
- Las utilidades `dark:` dependen de la clase `.dark` de la app (`@custom-variant`); los
  overrides manuales de `index.css` siguen siendo una capa frágil que conviene reducir.
