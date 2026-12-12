// src/features/dashboard/DashboardHero.tsx
// Portada del inicio: saludo, rol, fecha y la barra de herramientas con
// buscador global (Ctrl+K), estado de la API, frescura de datos y refresco.
import { useTranslation } from 'react-i18next'
import { RefreshCw, Search } from 'lucide-react'
import type { UserRole } from '../../api/auth.api'
import { ROLE_LABEL_KEYS } from '../../components/layout/navConfig'
import { Mascot } from '../../components/mascots/Mascot'
import { NotificationsBell } from './DashboardWidgets'

/** Estado de la API visto desde el inicio. */
export type ApiState = 'ok' | 'pending' | 'error'

const API_STATE_META: Record<ApiState, { dot: string; labelKey: string }> = {
  ok: { dot: 'bg-emerald-500', labelKey: 'dashboard.insights.hero.online' },
  pending: { dot: 'bg-amber-500', labelKey: 'dashboard.insights.hero.updating' },
  error: { dot: 'bg-rose-500', labelKey: 'dashboard.insights.hero.offline' },
}

interface DashboardHeroProps {
  firstName?: string
  role?: UserRole
  apiState: ApiState
  lastUpdated?: string
  refreshing: boolean
  onRefresh: () => void
  onSearch: () => void
}

export function DashboardHero({
  firstName,
  role,
  apiState,
  lastUpdated,
  refreshing,
  onRefresh,
  onSearch,
}: DashboardHeroProps) {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? 'es'
  const state = API_STATE_META[apiState]

  return (
    <section
      aria-label={t('dashboard.insights.hero.label')}
      className="relative rounded-3xl border border-neutral-200 bg-gradient-to-br from-blue-50 via-white to-amber-50 p-6 sm:p-8 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-slate-800"
    >
      {/* Decoración recortada en su propia capa: el hero NO recorta el
          desplegable de notificaciones. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl">
        <div className="absolute -right-12 -top-12 h-44 w-44 rounded-full bg-blue-100/70 blur-2xl dark:bg-blue-500/10" />
        <div className="absolute -bottom-16 left-1/3 h-40 w-40 rounded-full bg-amber-100/60 blur-2xl dark:bg-amber-500/10" />
      </div>

      <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {role && (
              <span className="rounded-full border border-neutral-200 bg-white/80 px-2.5 py-0.5 text-[11px] font-medium text-neutral-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
                {t(ROLE_LABEL_KEYS[role])}
              </span>
            )}
          </div>

          <h1 className="mt-3 text-2xl font-bold tracking-tight text-neutral-900 sm:text-3xl">
            {t('dashboard.greeting', { name: firstName ? `, ${firstName}` : '' })}
          </h1>
          <p className="mt-1 max-w-xl text-sm text-neutral-600">{t('dashboard.subtitle')}</p>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onSearch}
              className="press-3d inline-flex items-center gap-2 rounded-full border border-neutral-200 bg-white/80 px-3 py-1.5 text-sm text-neutral-600 backdrop-blur transition-colors hover:bg-white hover:text-neutral-900 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
            >
              <Search className="h-3.5 w-3.5" />
              {t('dashboard.insights.hero.search')}
              <kbd className="rounded border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 text-[10px] font-medium text-neutral-500">
                Ctrl K
              </kbd>
            </button>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 bg-white/80 px-3 py-1.5 text-xs font-medium text-neutral-600 backdrop-blur dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
              <span className={`h-2 w-2 rounded-full ${state.dot}`} />
              {t(state.labelKey)}
            </span>

            {lastUpdated && (
              <span className="text-xs text-neutral-500">
                {t('dashboard.updatedAt', {
                  time: new Date(lastUpdated).toLocaleString(locale, {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
                })}
              </span>
            )}

            <button
              type="button"
              onClick={onRefresh}
              aria-label={t('dashboard.insights.hero.refresh')}
              title={t('dashboard.insights.hero.refresh')}
              className="press-3d inline-flex h-8 w-8 items-center justify-center rounded-full border border-neutral-200 bg-white/80 text-neutral-600 backdrop-blur transition-colors hover:bg-white hover:text-neutral-900 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>

            <NotificationsBell role={role} />
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-center sm:justify-end">
          <Mascot variant="amarillo" className="h-24 w-auto sm:h-32" tracking />
        </div>
      </div>
    </section>
  )
}
