// src/components/layout/AppShell.tsx
// El "casco" de la zona privada: sidebar colapsable + topbar + contenido.
//  - Navegación DATA-DRIVEN (navConfig.ts): el menú se auto-filtra con
//    los roles del usuario de la sesión.
//  - El colapso se persiste en localStorage: la app recuerda tu gusto.
//  - En móvil (< lg) la sidebar es un drawer con hamburguesa — el mismo
//    corte que usa el layout de auth.
//  - Ocultar del menú NO basta: RequireRole (routes/guards.tsx) defiende
//    las rutas si alguien escribe la URL a mano (defensa en profundidad).
//  - Los textos salen de i18next: el shell cambia de idioma en caliente.
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChevronsLeft, ChevronsRight, LogOut, Menu, X } from 'lucide-react'
import { useAuth } from '../../features/auth/AuthProvider'
import { useAvatar } from '../../hooks/useAvatar'
import logoIcon from '../../assets/logo-icon.png'
import { Mascot } from '../mascots/Mascot'
import { OrbitMenu } from './OrbitMenu'
import { NAV_ITEMS, ROLE_LABEL_KEYS } from './navConfig'

const COLLAPSE_KEY = 'shell.sidebar-collapsed'

/** Campo de contraseña: el mismo disparador que usa el login para tapar los ojos. */
function isPasswordField(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement && target.type === 'password'
}

// Contenido compartido entre la sidebar de escritorio y el drawer móvil:
// una sola fuente de verdad para marca + menú + pie de usuario.
function SidebarContent({
  colapsada,
  mostrarToggle = false,
  onToggleColapso,
  onNavegar,
}: {
  colapsada: boolean
  mostrarToggle?: boolean
  onToggleColapso?: () => void
  onNavegar?: () => void
}) {
  const { t } = useTranslation()
  const { user, logout } = useAuth()
  const { avatar } = useAvatar()
  const visibles = NAV_ITEMS.filter((i) => user && i.roles.includes(user.role))

  const iniciales = (user?.name ?? '?')
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()

  return (
    <>
      {/* Marca */}
      <div className="shell-brand-row flex h-16 shrink-0 items-center justify-between gap-2 border-b border-neutral-200 px-4">
        <Link
          to="/"
          onClick={onNavegar}
          className={`brand-3d flex items-center gap-2.5 ${colapsada ? 'brand-3d--collapsed w-full justify-center' : ''}`}
        >
          <span className="brand-3d__badge flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl ring-1 ring-black/5">
            <img src={logoIcon} alt="" className="h-full w-full object-cover" />
          </span>
          <span className={`shell-label text-sm font-semibold text-neutral-900 ${colapsada ? 'shell-label--hidden' : ''}`}>
            {t('shell.brand')}
          </span>
        </Link>
        {!colapsada && <Mascot variant="turquesa" mono tracking className="mascot-3d h-9 w-auto shrink-0" />}
      </div>

      {/* Menú */}
      <nav className="shell-nav flex-1 space-y-1 overflow-y-auto p-3">
        {visibles.map(({ to, labelKey, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            onClick={onNavegar}
            title={colapsada ? t(labelKey) : undefined}
            className={({ isActive }) =>
              [
                'shell-nav__item flex items-center rounded-lg px-3 py-2 text-sm transition-colors',
                colapsada && 'shell-nav__item--collapsed justify-center px-0',
                isActive ? 'is-active font-semibold' : '',
              ]
                .filter(Boolean)
                .join(' ')
            }
          >
            <Icon className="shell-nav__icon h-5 w-5 shrink-0" />
            <span className={`shell-label ${colapsada ? 'shell-label--hidden' : ''}`}>{t(labelKey)}</span>
          </NavLink>
        ))}
      </nav>

      {/* Pie: usuario + acciones */}
      <div className="shrink-0 border-t border-neutral-200 p-3">
        <div className={`shell-user flex items-center ${colapsada ? 'shell-user--collapsed justify-center' : 'px-2'}`}>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-neutral-900 text-xs font-semibold text-white">
            {avatar ? <img src={avatar} alt="" className="h-full w-full object-cover" /> : iniciales}
          </span>
          <div className={`shell-label min-w-0 ${colapsada ? 'shell-label--hidden' : ''}`}>
            <p className="truncate text-sm font-medium text-neutral-900">{user?.name}</p>
            <p className="truncate text-xs text-neutral-500">{user ? t(ROLE_LABEL_KEYS[user.role]) : ''}</p>
          </div>
        </div>
        <div className={`mt-2 flex gap-1 ${colapsada ? 'justify-center' : ''}`}>
          {mostrarToggle && (
            <button
              type="button"
              aria-label={colapsada ? t('shell.expandMenu') : t('shell.collapseMenu')}
              onClick={onToggleColapso}
              title={colapsada ? t('shell.expandMenu') : t('shell.collapseMenu')}
              className="press-3d flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900"
            >
              {colapsada ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
            </button>
          )}
          <button
            type="button"
            aria-label={t('shell.logout')}
            onClick={logout}
            title={t('shell.logout')}
            className="press-3d flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </>
  )
}

export function AppShell() {
  const { t } = useTranslation()
  // Estado inicial leído UNA vez desde localStorage (preferencia persistente)
  const [colapsada, setColapsada] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1')
  const [drawerAbierto, setDrawerAbierto] = useState(false)
  // El drawer se queda montado mientras corre su animación de salida.
  const [drawerCerrando, setDrawerCerrando] = useState(false)
  // Header que se esconde al bajar y reaparece al subir.
  const [oculto, setOculto] = useState(false)
  const location = useLocation()
  // Panel lateral: el parallax escribe --tilt-x/--tilt-y sobre el <aside>.
  const sidebarRef = useRef<HTMLElement>(null)

  // Parallax 3D del sidebar: se inclina apenas hacia el cursor. Solo con
  // ratón fino (en táctil no hay hover) y sin `prefers-reduced-motion`.
  useEffect(() => {
    const el = sidebarRef.current
    if (!el || !window.matchMedia) return
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let frame = 0
    const reset = () => {
      el.style.setProperty('--tilt-x', '0deg')
      el.style.setProperty('--tilt-y', '0deg')
    }
    const onMove = (event: PointerEvent) => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const rect = el.getBoundingClientRect()
        if (!rect.width || !rect.height) return
        const nx = (event.clientX - rect.left) / rect.width - 0.5
        const ny = (event.clientY - rect.top) / rect.height - 0.5
        el.style.setProperty('--tilt-y', `${(nx * 6).toFixed(2)}deg`)
        el.style.setProperty('--tilt-x', `${(-ny * 4).toFixed(2)}deg`)
      })
    }

    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerleave', reset)
    return () => {
      if (frame) cancelAnimationFrame(frame)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerleave', reset)
    }
  }, [])

  useEffect(() => {
    let lastY = window.scrollY
    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const y = window.scrollY
        if (y < 80) setOculto(false)
        else if (y > lastY + 4) setOculto(true)
        else if (y < lastY - 4) setOculto(false)
        lastY = y
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [])

  function toggleColapso() {
    setColapsada((actual) => {
      localStorage.setItem(COLLAPSE_KEY, actual ? '0' : '1')
      return !actual
    })
  }

  function abrirDrawer() {
    setDrawerCerrando(false)
    setDrawerAbierto(true)
  }

  function cerrarDrawer() {
    if (drawerAbierto) setDrawerCerrando(true)
  }

  // Al terminar la animación de salida se desmonta el drawer.
  function onDrawerAnimationEnd(event: React.AnimationEvent<HTMLElement>) {
    if (event.target !== event.currentTarget || !drawerCerrando) return
    setDrawerAbierto(false)
    setDrawerCerrando(false)
  }

  useEffect(() => {
    if (!drawerAbierto) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerCerrando(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawerAbierto])

  // Título del topbar: el ítem de nav cuya ruta coincide con la actual.
  // Rutas fuera del menú (p. ej. /perfil) tienen título propio.
  const itemActual = NAV_ITEMS.find((i) =>
    i.to === '/' ? location.pathname === '/' : location.pathname.startsWith(i.to),
  )
  const titulo = itemActual
    ? t(itemActual.labelKey)
    : location.pathname === '/perfil'
      ? t('shell.myProfile')
      : t('shell.titleFallback')

  // Fondo por sección: Inicio, Paradas, Rutas, Criterios, Reprogramaciones,
  // Reportes, Repartidores, Coordinadores, Supervisores, Centros y Administración
  // tienen su propia capa fotográfica. Para añadir otro menú basta
  // con mapear su ruta a una clase (el CSS de cada fondo vive en index.css).
  const fondoPagina =
    location.pathname === '/'
      ? 'home-bg'
      : location.pathname.startsWith('/paradas')
        ? 'paradas-bg'
        : location.pathname.startsWith('/rutas')
          ? 'rutas-bg'
          : location.pathname.startsWith('/criterios')
            ? 'criterios-bg'
            : location.pathname.startsWith('/reprogramaciones')
              ? 'reprogramaciones-bg'
              : location.pathname.startsWith('/reportes')
                ? 'reportes-bg'
                : location.pathname.startsWith('/repartidores')
                  ? 'repartidores-bg'
                  : location.pathname.startsWith('/coordinadores')
                    ? 'coordinadores-bg'
                    : location.pathname.startsWith('/supervisores')
                      ? 'supervisores-bg'
                      : location.pathname.startsWith('/centros')
                        ? 'centros-bg'
                        : location.pathname.startsWith('/admin')
                          ? 'administracion-bg'
                          : 'bg-neutral-50'

  return (
    <div
      className={`min-h-screen text-neutral-900 ${fondoPagina}`}
      onFocus={(event) => {
        if (isPasswordField(event.target)) event.currentTarget.setAttribute('data-eyes', 'cover')
      }}
      onBlur={(event) => {
        if (isPasswordField(event.target)) event.currentTarget.removeAttribute('data-eyes')
      }}
    >
      {/* ── Sidebar de escritorio: fija, colapsable ── */}
      <aside
        ref={sidebarRef}
        className={`shell-sidebar fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-neutral-200 bg-white shell-width-transition lg:flex ${
          colapsada ? 'w-[68px]' : 'w-64'
        }`}
      >
        {/* Tirador 3D en el canto: abre/cierra la barra sin buscar el botón del pie. */}
        <button
          type="button"
          onClick={toggleColapso}
          aria-label={colapsada ? t('shell.expandMenu') : t('shell.collapseMenu')}
          title={colapsada ? t('shell.expandMenu') : t('shell.collapseMenu')}
          className="sidebar-handle press-3d absolute -right-3 top-24 z-10 hidden h-11 w-5 items-center justify-center rounded-r-full border border-l-0 border-white/50 bg-white/40 text-neutral-500 backdrop-blur-xl hover:text-neutral-900 lg:flex dark:border-white/10 dark:bg-white/5 dark:text-neutral-500 dark:hover:text-white"
        >
          {colapsada ? <ChevronsRight className="h-3.5 w-3.5" /> : <ChevronsLeft className="h-3.5 w-3.5" />}
        </button>
        <SidebarContent colapsada={colapsada} mostrarToggle onToggleColapso={toggleColapso} />
      </aside>

      {/* ── Drawer móvil ── */}
      {drawerAbierto && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label={t('shell.closeMenu')}
            className={`absolute inset-0 bg-neutral-950/35 backdrop-blur-[2px] ${drawerCerrando ? 'drawer-backdrop--closing' : 'drawer-backdrop'}`}
            onClick={cerrarDrawer}
          />
          <aside
            onAnimationEnd={onDrawerAnimationEnd}
            className={`drawer-3d absolute inset-y-0 left-0 flex w-64 flex-col bg-white shadow-xl ${drawerCerrando ? 'drawer-3d--closing' : ''}`}
          >
            <button
              type="button"
              aria-label={t('shell.closeMenu')}
              onClick={cerrarDrawer}
              className="press-3d absolute right-3 top-4 z-10 rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarContent colapsada={false} onNavegar={cerrarDrawer} />
          </aside>
        </div>
      )}

      {/* ── Columna principal: topbar + contenido ── */}
      <div
        className={`flex min-h-screen flex-col shell-pad-transition ${
          colapsada ? 'lg:pl-[68px]' : 'lg:pl-64'
        }`}
      >
        {/* Header flotante de cristal: píldora sticky separada del borde.
            Se oculta al bajar y vuelve al subir; nunca con el menú de usuario abierto. */}
        <header
          className={`glass-header sticky top-3 z-30 mx-3 flex h-14 shrink-0 items-center gap-2 rounded-full border border-neutral-200 bg-white/20 px-3 shadow-[0_20px_50px_-30px_rgba(15,23,42,0.45)] backdrop-blur-3xl backdrop-saturate-150 transition-all duration-300 ease-out sm:mx-6 sm:h-16 sm:gap-3 sm:px-5 dark:bg-neutral-900/20 dark:shadow-[0_20px_50px_-30px_rgba(0,0,0,0.9)] ${
            oculto ? '-translate-y-[130%] opacity-0' : 'translate-y-0 opacity-100'
          }`}
        >
          <span className="glass-sheen" aria-hidden="true" />
          <button
            type="button"
            onClick={abrirDrawer}
            aria-label={t('shell.openMenu')}
            className="press-3d rounded-full p-2 text-neutral-700 transition-colors hover:bg-white/40 hover:text-neutral-900 lg:hidden dark:text-neutral-200 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <Menu className="h-5 w-5" />
          </button>

          <h1 className="min-w-0 truncate text-sm font-semibold text-neutral-900 dark:text-neutral-50">{titulo}</h1>

          <div className="ml-auto flex shrink-0 items-center gap-1">
            <OrbitMenu />
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div key={location.pathname} className="page-enter">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
