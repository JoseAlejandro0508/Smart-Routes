// src/pages/DashboardPage.tsx
// Inicio de la zona privada: una landing operativa con portada, KPIs, alertas,
// accesos rápidos y widgets por rol. Todo dato viene de un endpoint real; si el
// backend no responde se muestra un estado pendiente/error, nunca cifras falsas.
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useIsFetching, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Activity, CheckCircle2, ClipboardList, Clock3, RefreshCw } from 'lucide-react'
import { backendCapabilities, isBackendPending } from '../api/capabilities'
import { dashboardApi } from '../api/dashboard.api'
import { StatCard } from '../components/ui/StatCard'
import { FlipCard } from '../components/ui/FlipCard'
import { useAuth } from '../features/auth/AuthProvider'
import { CommandPalette } from '../features/dashboard/CommandPalette'
import { DashboardHero } from '../features/dashboard/DashboardHero'
import {
  ActivityTimelineWidget,
  AlertsWidget,
  CenterReportsWidget,
  DeadlineRiskWidget,
  DeliveryPerformanceWidget,
  DeliveryTypesWidget,
  OrdersStatusWidget,
  PriorityCorrelationWidget,
  ReschedulingsWidget,
  RoutesOverviewWidget,
  SuccessRateCard,
  TodayRouteWidget,
  UrgentOrdersWidget,
  WeeklyRoutesWidget,
} from '../features/dashboard/DashboardWidgets'
import { NAV_ITEMS } from '../components/layout/navConfig'
import type { UserRole } from '../api/auth.api'

const KPI_ITEMS = [
  { key: 'totalOrders', labelKey: 'dashboard.kpis.totalOrders', icon: ClipboardList, tone: 'blue' },
  { key: 'activeRoutes', labelKey: 'dashboard.kpis.activeRoutes', icon: Activity, tone: 'amber' },
  { key: 'pendingDeliveries', labelKey: 'dashboard.kpis.pendingDeliveries', icon: Clock3, tone: 'rose' },
  { key: 'completedDeliveries', labelKey: 'dashboard.kpis.completedDeliveries', icon: CheckCircle2, tone: 'emerald' },
] as const

const VISIBLE_KPIS_BY_ROLE: Record<UserRole, Array<(typeof KPI_ITEMS)[number]['key']>> = {
  Administrator: ['totalOrders', 'activeRoutes', 'pendingDeliveries', 'completedDeliveries'],
  LogisticsCoordinator: ['totalOrders', 'activeRoutes', 'pendingDeliveries', 'completedDeliveries'],
  OperationsSupervisor: ['activeRoutes', 'pendingDeliveries', 'completedDeliveries'],
  DeliveryPerson: ['activeRoutes', 'pendingDeliveries', 'completedDeliveries'],
}

/** Claves que refresca el botón de actualizar de la portada. */
const REFRESH_KEYS = [
  ['dashboard'],
  ['dashboard-summary'],
  ['reschedulings'],
  ['delivery-reports-by-center'],
  ['report'],
  ['assigned-routes'],
  ['route-map'],
]

function SectionHeading({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2 pt-2">
      <h2 className="text-base font-semibold tracking-tight text-neutral-900">{title}</h2>
      {hint && <p className="text-xs text-neutral-500">{hint}</p>}
    </div>
  )
}

export function DashboardPage() {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? 'es'
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const isFetching = useIsFetching()
  const [searchOpen, setSearchOpen] = useState(false)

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

  const isCoordinator = user?.role === 'LogisticsCoordinator'
  const isDeliveryPerson = user?.role === 'DeliveryPerson'
  const canSeeReports =
    user?.role === 'Administrator' ||
    user?.role === 'OperationsSupervisor' ||
    user?.role === 'LogisticsCoordinator'

  const apiState = summary.isError
    ? 'error'
    : summary.isPending && dashboardAvailable
      ? 'pending'
      : 'ok'

  // Ctrl/Cmd+K abre el buscador global desde cualquier punto del inicio.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  function refresh() {
    for (const queryKey of REFRESH_KEYS) {
      void queryClient.invalidateQueries({ queryKey })
    }
  }

  return (
    <div className="space-y-6">
      <DashboardHero
        firstName={firstName}
        role={user?.role}
        apiState={apiState}
        lastUpdated={summary.data?.generatedAt}
        refreshing={isFetching > 0}
        onRefresh={refresh}
        onSearch={() => setSearchOpen(true)}
      />

      {/* Card de cambio: elemento interactivo de bienvenida al inicio. */}
      <section aria-label={t('dashboard.flipCard.label')} className="flex justify-center sm:justify-start">
        <FlipCard front={t('dashboard.flipCard.front')} back={t('dashboard.flipCard.back')} />
      </section>

      {/* KPIs del resumen del backend + tasa de éxito calculada de entregas reales */}
      <section aria-label={t('dashboard.ariaKpis')} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {visibleItems.map(({ key, labelKey, icon, tone }, i) => (
          <StatCard
            key={key}
            label={t(labelKey)}
            icon={icon}
            tone={tone}
            delay={i * 60}
            loading={!summaryPending && summary.isPending}
            empty={summaryPending ? t('dashboard.backendPending') : undefined}
            error={!summaryPending && summary.isError ? t('common.notAvailable') : undefined}
            value={summary.data?.[key]?.toLocaleString(locale)}
          />
        ))}
        <SuccessRateCard />
      </section>

      <AlertsWidget role={user?.role} />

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

      <SectionHeading
        title={t('dashboard.insights.sections.operations')}
        hint={t('dashboard.insights.sections.operationsHint')}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        {isCoordinator && <OrdersStatusWidget />}
        {isCoordinator && <UrgentOrdersWidget />}
        {isCoordinator && <DeliveryTypesWidget />}
        {isCoordinator && <DeadlineRiskWidget />}
        <RoutesOverviewWidget />
        <WeeklyRoutesWidget />
        <ReschedulingsWidget />
        <CenterReportsWidget />
      </div>

      {isDeliveryPerson && (
        <>
          <SectionHeading
            title={t('dashboard.insights.sections.delivery')}
            hint={t('dashboard.insights.sections.deliveryHint')}
          />
          <TodayRouteWidget />
        </>
      )}

      {canSeeReports && backendCapabilities.reports && (
        <>
          <SectionHeading
            title={t('dashboard.insights.sections.analytics')}
            hint={t('dashboard.insights.sections.analyticsHint')}
          />
          <div className="grid gap-4 lg:grid-cols-2">
            <DeliveryPerformanceWidget />
            <PriorityCorrelationWidget />
          </div>
        </>
      )}

      <SectionHeading
        title={t('dashboard.insights.sections.activity')}
        hint={t('dashboard.insights.sections.activityHint')}
      />
      <ActivityTimelineWidget />

      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  )
}
