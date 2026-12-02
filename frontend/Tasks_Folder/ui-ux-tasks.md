# UI/UX — Tareas pendientes

Ubicación: `frontend/Tasks_Folder/ui-ux-tasks.md`

Estado: en ejecución. Todas las tareas son de frontend puro (no requieren backend ni descargas masivas).

---

## 1. Modo oscuro — COMPLETADO

- [x] `ThemeProvider` creado (`src/features/theme/ThemeProvider.tsx`) con persistencia en `localStorage`
- [x] `ThemeToggle` integrado en el topbar de `AppShell`
- [x] Clase `dark` aplicada en `<html>` y estilos base en `src/index.css`
- [x] Integración en `App.tsx`
- [x] Reglas CSS de modo oscuro expandidas para cubrir bg-white, bg-neutral-50, bg-rose-50, bg-amber-50, bg-emerald-50, text-neutral-900/700/600/500/400, text-rose-700/emerald-700/amber-700, border-neutral-200/100/300, border-rose-200, hover:bg-neutral-100/50/700, shadow-lg, bg-rose-500/orange-500/yellow-400, ring-rose-200/emerald-200

---

## 2. Accesibilidad (a11y) — EN PROGRESO

- [x] Botones con solo icono revisados en pantallas principales; filtros de pedidos tienen nombre accesible y errores del formulario asociados a los campos.
- [ ] Auditoría completa de botones icon-only secundarios y formularios de criterios/acciones menos frecuentes; AppShell y acciones principales ya tienen nombres accesibles.
- [x] Modal de incidencia con `role=dialog`, `aria-modal`, foco inicial, ciclo de Tab, Escape y restauración del foco.
- [x] Foco visible global para navegación por teclado.
- [x] `scope="col"` añadido a cabeceras de tabla en Pedidos, Rutas y Paradas
- [ ] `aria-label` / `aria-labelledby` en botones sin texto visible (botones de acción en tablas, iconos)
- [ ] `aria-*` en modales (abrir/cerrar, focus atrapado)
- [x] Foco visible en navegación por teclado (Tab, Enter, Espacio)
- [x] Labels asociados en formularios principales y administrativos; `TextField` genera IDs únicos
- [x] Errores principales asociados con `aria-describedby` / `aria-invalid`; faltan campos dinámicos de Criterios y algunas acciones secundarias
- [x] Navegación con Tab probada en Pedidos, Rutas, Paradas, Centros y Perfil
- [x] Respetar `prefers-reduced-motion` globalmente, además de las animaciones de auth

---

## 3. Responsive

- [x] `AppShell`: sidebar fija en escritorio, drawer en móvil (< lg) — ya implementado
- [x] Tablas principales de pedidos, rutas y paradas tienen scroll horizontal y ancho mínimo
- [x] Formularios principales usan grids que apilan campos en móvil
- [x] Verificación visual de vistas públicas en 390/768/1440 px, sin overflow horizontal
- [ ] Verificación visual de vistas autenticadas en móvil/tablet/escritorio (requiere backend/sesión)
- [ ] Verificar mapa en móvil con sesión y mapa cargado (Leaflet ya llama `invalidateSize` al cambiar tamaño)
- [ ] Verificar menú de usuario y topbar en pantallas pequeñas dentro de la app autenticada

---

## 4. Estados de carga, vacío y error

- [x] Dashboard y Reportes ya muestran "Pendiente de backend" cuando corresponde
- [ ] Estado de carga (skeleton/spinner) en consultas de TanStack Query
- [ ] Estado vacío ("No hay datos") en todas las listas
- [ ] Estado de error con botón "Reintentar" en consultas principales; falta auditoría de vistas secundarias y pruebas de todas las ramas
- [ ] Toasts consistentes para éxito/error en todas las mutaciones

---

## 5. Transiciones y animaciones

- [x] Transiciones CSS suaves en cambio de página, modal de incidencia y listas principales
- [x] Entrada suave del modal de incidencia
- [x] Transición breve de cambio de página
- [x] Respetar `prefers-reduced-motion: reduce` globalmente

---

## 6. Rendimiento y bundle

- [x] Build de producción pasa (`vite build` + `tsc -b`)
- [x] Lazy loading de páginas (`React.lazy` + `Suspense`)
- [x] Recharts y jsPDF/html2canvas se cargan dinámicamente; Leaflet queda bajo la carga diferida de rutas
- [x] Revisar tamaño de chunks: ninguno supera 500 kB (máximo ≈433 kB)
- [ ] Ejecutar Lighthouse (después de lazy loading e imports dinámicos)

---

## 7. Pulido visual general

- [ ] Unificar estilo de botones primarios/secundarios (PrimaryButton ya cubre auth y formularios principales; quedan acciones secundarias)
- [ ] Unificar campos de formulario (TextField ya cubre auth, perfil, actores, pedidos, rutas, paradas y centros; faltan criterios y controles select)
- [ ] Estados hover/focus/active consistentes
- [ ] Espaciado y tipografía consistentes (escala Tailwind)
- [ ] Estados vacíos visuales: `EmptyState` ya se usa en usuarios y actores; quedan listas secundarias

---

## Criterio de "UI/UX terminado"

- [ ] Modo claro/oscuro funcional y persistente
- [ ] a11y: formularios principales navegables solo con teclado
- [ ] Responsive verificado en móvil, tablet y escritorio para vistas autenticadas (vistas públicas verificadas; falta sesión real)
- [ ] Todas las páginas tienen estados de carga, vacío y error
- [ ] Build pasa; Lighthouse pendiente (herramienta no instalada y registry npm no accesible en esta sesión)
- [ ] Sin colores hardcodeados que rompan el modo oscuro
