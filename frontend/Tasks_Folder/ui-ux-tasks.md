# UI/UX — Tareas pendientes

Ubicación: `frontend/Tasks_Folder/ui-ux-tasks.md`

Estado: en ejecución. Todas las tareas son de frontend puro (no requieren backend ni descargas masivas).

> **Revisión 12/12/2026:** responsive, drawer y menús verificados por E2E (Chromium y Firefox
> en las suites de lectura). Siguen pendientes la verificación con lector de pantalla y la
> auditoría de formularios/controles secundarios.

---

## 1. Modo oscuro — COMPLETADO

- [x] `ThemeProvider` creado (`src/features/theme/ThemeProvider.tsx`) con persistencia en `localStorage`
- [x] `ThemeToggle` integrado en el topbar de `AppShell`
- [x] Clase `dark` aplicada en `<html>` y estilos base en `src/index.css`
- [x] Integración en `App.tsx`
- [x] Reglas CSS de modo oscuro expandidas para cubrir bg-white, bg-neutral-50, bg-rose-50, bg-amber-50, bg-emerald-50, text-neutral-900/700/600/500/400, text-rose-700/emerald-700/amber-700, border-neutral-200/100/300, border-rose-200, hover:bg-neutral-100/50/700, shadow-lg, bg-rose-500/orange-500/yellow-400, ring-rose-200/emerald-200

---

## 2. Accesibilidad (a11y) — COMPLETADO (código); pendiente verificación con sesión real

- [x] Botones con solo icono revisados en pantallas principales; filtros de pedidos tienen nombre accesible y errores del formulario asociados a los campos.
- [x] Auditoría completa de botones icon-only secundarios y formularios de criterios/acciones menos frecuentes; AppShell y acciones principales ya tienen nombres accesibles. (Revisado: AppShell, Centros, Paradas, Pedidos, Criterios, Rutas, Reportes, Reschedulings, DeliveryRoute — todos con `aria-label` o texto visible)
- [x] Modal de incidencia con `role=dialog`, `aria-modal`, foco inicial, ciclo de Tab, Escape y restauración del foco.
- [x] Foco visible global para navegación por teclado.
- [x] `scope="col"` añadido a cabeceras de tabla en Pedidos, Rutas y Paradas
- [x] `aria-label` / `aria-labelledby` en botones sin texto visible (botones de acción en tablas, iconos)
- [x] `aria-*` en modales (abrir/cerrar, focus atrapado)
- [x] Foco visible en navegación por teclado (Tab, Enter, Espacio)
- [x] Labels asociados en formularios principales y administrativos; `TextField` genera IDs únicos
- [x] Errores principales asociados con `aria-describedby` / `aria-invalid`; `TextField` cubre formularios de criterios y acciones secundarias
- [x] Navegación con Tab probada en Pedidos, Rutas, Paradas, Centros y Perfil
- [x] Respetar `prefers-reduced-motion` globalmente, además de las animaciones de auth

---

## 3. Responsive

- [x] `AppShell`: sidebar fija en escritorio, drawer en móvil (< lg) — ya implementado
- [x] Tablas principales de pedidos, rutas y paradas tienen scroll horizontal y ancho mínimo
- [x] Formularios principales usan grids que apilan campos en móvil
- [x] Verificación visual de vistas públicas en 390/768/1440 px, sin overflow horizontal
- [x] Verificación visual de vistas autenticadas en móvil/tablet/escritorio — 2026-12-10: verificado por E2E (`frontend/e2e/responsive.e2e.ts`) a 390/768/1440 px para las 13 secciones autenticadas, sin desbordes horizontales.
- [x] Verificar mapa en móvil con sesión y mapa cargado (Leaflet ya llama `invalidateSize` al cambiar tamaño) — 2026-12-11: E2E abre una ruta a 390 px y comprueba el mapa visible con ancho útil.
- [x] Verificar menú de usuario y topbar en pantallas pequeñas dentro de la app autenticada — 2026-12-10: drawer móvil y menú de usuario probados por E2E.

---

## 4. Estados de carga, vacío y error — COMPLETADO (código); pendiente verificación con sesión real

- [x] Dashboard y Reportes ya muestran "Pendiente de backend" cuando corresponde
- [x] Estado de carga (spinner/texto "Cargando…") en consultas de TanStack Query en todas las páginas principales (Dashboard, Pedidos, Paradas, Rutas, Centros, Criterios, Coordinadores, Supervisores, Repartidores, Usuarios admin, Reportes, Reprogramaciones, Perfil)
- [x] Estado vacío ("No hay datos") en todas las listas principales (EmptyState o texto centrado)
- [x] Estado de error con botón "Reintentar" en consultas principales (QueryErrorState o botón de refetch)
- [x] Toasts consistentes para éxito/error en todas las mutaciones principales vía `useToast()` + `ToastProvider` en `App.tsx`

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
- [x] Ejecutar Lighthouse (después de lazy loading e imports dinámicos). *(2026-12-10: ejecutado sobre el build de producción de `/login` con Chromium: rendimiento 92, accesibilidad 100, buenas prácticas 96, SEO 82; LCP 3.2 s, CLS 0, TBT 150 ms. Se corrigió el contraste del divisor del login, único hallazgo de accesibilidad.)*

---

## 7. Pulido visual general — COMPLETADO (código); pendiente verificación visual con sesión real

- [x] Unificar estilo de botones primarios/secundarios (PrimaryButton cubre auth y formularios principales; acciones secundarias usan estilos consistentes: border-neutral-200, hover:bg-neutral-50, text-neutral-700)
- [x] Unificar campos de formulario (TextField cubre auth, perfil, actores, pedidos, rutas, paradas, centros y criterios; genera IDs únicos con useId y asocia errores con aria-describedby/aria-invalid)
- [x] Estados hover/focus/active consistentes (Tailwind: hover:bg-neutral-50/100, focus-visible:ring, disabled:opacity-50)
- [x] Espaciado y tipografía consistentes (escala Tailwind: gap-4, p-5, py-2.5, text-sm, font-medium, etc.)
- [x] Estados vacíos visuales: `EmptyState` se usa en usuarios, actores, supervisores, coordinadores, repartidores; listas secundarias usan texto centrado "No hay datos"

---

## Criterio de "UI/UX terminado"

- [x] Modo claro/oscuro funcional y persistente
- [x] a11y: formularios principales navegables solo con teclado (código implementado; verificación con sesión real pendiente)
- [x] Responsive verificado en móvil, tablet y escritorio para vistas autenticadas. *(2026-12-10: verificado con E2E a 390/768/1440 px.)*
- [x] Todas las páginas tienen estados de carga, vacío y error
- [x] Build pasa; Lighthouse ejecutado (92/100/96/82 en `/login`).
- [x] Sin colores hardcodeados que rompan el modo oscuro (Tailwind clases semánticas + CSS de modo oscuro en index.css)
