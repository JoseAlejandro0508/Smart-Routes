// src/pages/DashboardPage.tsx
// Home de la zona privada: resumen operativo adaptado al rol autenticado.
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Activity, CheckCircle2, ClipboardList, Clock3, RefreshCw } from 'lucide-react'
import { backendCapabilities, isBackendPending } from '../api/capabilities'
import { dashboardApi } from '../api/dashboard.api'
import { useAuth } from '../features/auth/AuthProvider'
import { NAV_ITEMS, ROLE_LABEL_KEYS } from '../components/layout/navConfig'
import type { UserRole } from '../api/auth.api'

const KPI_ITEMS = [
  { key: 'totalOrders', labelKey: 'dashboard.kpis.totalOrders', icon: ClipboardList, tone: 'bg-blue-50 text-blue-700' },
  { key: 'activeRoutes', labelKey: 'dashboard.kpis.activeRoutes', icon: Activity, tone: 'bg-amber-50 text-amber-700' },
  { key: 'pendingDeliveries', labelKey: 'dashboard.kpis.pendingDeliveries', icon: Clock3, tone: 'bg-rose-50 text-rose-700' },
  { key: 'completedDeliveries', labelKey: 'dashboard.kpis.completedDeliveries', icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-700' },
] as const

const VISIBLE_KPIS_BY_ROLE: Record<UserRole, Array<(typeof KPI_ITEMS)[number]['key']>> = {
  Administrator: ['totalOrders', 'activeRoutes', 'pendingDeliveries', 'completedDeliveries'],
  LogisticsCoordinator: ['totalOrders', 'activeRoutes', 'pendingDeliveries', 'completedDeliveries'],
  OperationsSupervisor: ['activeRoutes', 'pendingDeliveries', 'completedDeliveries'],
  DeliveryPerson: ['activeRoutes', 'pendingDeliveries', 'completedDeliveries'],
}

export function DashboardPage() {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const locale = i18n.resolvedLanguage ?? 'es'
  const dashboardAvailable = backendCapabilities.dashboardSummary
  const summary = useQuery({
    queryKey: ['dashboard-summary', user?.id],
    queryFn: dashboardApi.getSummary,
    enabled: Boolean(user) && dashboardAvailable,
  })
  const summaryPending = !dashboardAvailable || isBackendPending(summary.error)

  const firstName = user?.name?.split(' ')[0] ?? user?.email
  const visibleItems = useMemo(() => {
    const allowed = user ? VISIBLE_KPIS_BY_ROLE[user.role] : KPI_ITEMS.map((item) => item.key)
    return KPI_ITEMS.filter((item) => allowed.includes(item.key))
  }, [user])

  // Accesos rápidos: las primeras secciones del menú que el rol puede abrir.
  const quickActions = useMemo(
    () => NAV_ITEMS.filter((item) => item.to !== '/' && (!user || item.roles.includes(user.role))).slice(0, 4),
    [user],
  )

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
          {t('dashboard.greeting', { name: firstName ? `, ${firstName}` : '' })}
        </h1>
        <p className="mt-1 text-sm text-neutral-500">{t('dashboard.subtitle')}</p>
      </header>

      <section aria-label={t('dashboard.ariaKpis')} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {visibleItems.map(({ key, labelKey, icon: Icon, tone }, i) => (
          <div
            key={key}
            className="card-enter lift-3d rounded-2xl border border-neutral-200 bg-white p-5"
            style={{ animationDelay: `${i * 60}ms` } as React.CSSProperties}
          >
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm font-medium text-neutral-500">{t(labelKey)}</p>
              <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tone}`}>
                <Icon className="h-5 w-5" />
              </span>
            </div>
            {summaryPending ? (
              <p className="mt-4 text-sm text-neutral-500">{t('dashboard.backendPending')}</p>
            ) : summary.isPending ? (
              <div className="mt-4 h-9 w-20 animate-pulse rounded-lg bg-neutral-100" />
            ) : summary.isError ? (
              <p className="mt-4 text-sm text-rose-600">{t('common.notAvailable')}</p>
            ) : (
              <p className="mt-3 text-3xl font-semibold tracking-tight text-neutral-900">
                {summary.data[key].toLocaleString(locale)}
              </p>
            )}
          </div>
        ))}
      </section>

      {quickActions.length > 0 && (
        <section aria-label={t('dashboard.quickActions')}>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-neutral-900">{t('dashboard.quickActions')}</h2>
            <p className="text-xs text-neutral-500">{t('dashboard.quickActionsHint')}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {quickActions.map(({ to, labelKey, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                aria-label={t('dashboard.openSection', { section: t(labelKey) })}
                className="group lift-3d flex items-center gap-3 rounded-2xl border border-neutral-200 bg-white p-4 transition-colors hover:border-neutral-300 hover:bg-neutral-50"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-neutral-100 text-neutral-600 transition-colors group-hover:bg-neutral-900 group-hover:text-white">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="text-sm font-medium text-neutral-800">{t(labelKey)}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {summaryPending ? (
        <div
          role="status"
          className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-700"
        >
          {t('dashboard.backendPendingDetail')}
        </div>
      ) : summary.isError ? (
        <div role="alert" className="flex items-center justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <span>{t('dashboard.error')}</span>
          <button
            type="button"
            onClick={() => summary.refetch()}
            className="inline-flex items-center gap-2 rounded-lg px-3 py-1.5 font-medium hover:bg-rose-100"
          >
            <RefreshCw className="h-4 w-4" /> {t('dashboard.retry')}
          </button>
        </div>
      ) : null}

      <section className="rounded-2xl border border-neutral-200 bg-white p-5">
        <p className="text-xs font-medium uppercase tracking-wide text-neutral-400">{t('dashboard.session')}</p>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-neutral-900">{user?.email}</p>
            {user && <p className="mt-1 text-sm text-neutral-500">{t(ROLE_LABEL_KEYS[user.role])}</p>}
          </div>
          {summary.data && (
            <p className="text-xs text-neutral-400">
              {t('dashboard.updatedAt', {
                time: new Date(summary.data.generatedAt).toLocaleTimeString(locale, {
                  hour: '2-digit',
                  minute: '2-digit',
                }),
              })}
            </p>
          )}
        </div>
      </section>
    </div>
  )
}
