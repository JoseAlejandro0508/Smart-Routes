// src/features/dashboard/DashboardWidgets.tsx
// Widgets del inicio: cada tarjeta resume una fuente de datos REAL del backend
// y se adapta al rol autenticado. Nunca inventan cifras: si el endpoint falla o
// no hay datos se muestra un estado vacío o de error explícito.
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarClock,
  CheckCircle2,
  Clock3,
  MapPinOff,
  Package,
  RefreshCw,
  Route as RouteIcon,
  Target,
  Truck,
  X,
} from 'lucide-react'
import type { UserRole } from '../../api/auth.api'
import type { DeliveryResult } from '../../api/deliveries.api'
import type { DeliveryType, OrderStatus } from '../../api/orders.api'
import type { ReportId } from '../../api/reports.api'
import type { RouteStatus } from '../../api/routes.api'
import { ROLE_LABEL_KEYS } from '../../components/layout/navConfig'
import { ReportChart } from '../../components/ui/ReportChart'
import { StatCard } from '../../components/ui/StatCard'
import { useAuth } from '../auth/AuthProvider'
import {
  useActivityFeed,
  useCenterDeliveryReports,
  useDashboardAlerts,
  useDeliveryTypes,
  useOrdersByStatus,
  usePendingDeadlines,
  useReport,
  useReschedulingSummary,
  useRoutesOverview,
  useTodayRoute,
  useUrgentPendingOrders,
} from './useDashboardInsights'
import { useSeenAlerts } from './useSeenAlerts'

// El mapa arrastra Leaflet: se carga solo cuando hay una ruta que dibujar.
const RouteMap = lazy(() =>
  import('../../components/RouteMap').then((module) => ({ default: module.RouteMap })),
)

const ORDER_STATUSES: OrderStatus[] = ['Pending', 'InRoute', 'Delivered', 'Returned']
const DELIVERY_TYPES: DeliveryType[] = ['Parcel', 'Documents', 'Perishable']
const ROUTE_STATUSES: RouteStatus[] = ['PendingApproval', 'Approved', 'Rejected', 'InModification']

const ORDER_STATUS_TONES: Record<OrderStatus, { bar: string; dot: string }> = {
  Pending: { bar: 'bg-blue-500', dot: 'bg-blue-500' },
  InRoute: { bar: 'bg-amber-500', dot: 'bg-amber-500' },
  Delivered: { bar: 'bg-emerald-500', dot: 'bg-emerald-500' },
  Returned: { bar: 'bg-rose-500', dot: 'bg-rose-500' },
}

const ROUTE_STATUS_TONES: Record<RouteStatus, { bar: string; dot: string }> = {
  PendingApproval: { bar: 'bg-amber-500', dot: 'bg-amber-500' },
  Approved: { bar: 'bg-emerald-500', dot: 'bg-emerald-500' },
  Rejected: { bar: 'bg-rose-500', dot: 'bg-rose-500' },
  InModification: { bar: 'bg-blue-500', dot: 'bg-blue-500' },
}

const DELIVERY_TYPE_TONES: Record<DeliveryType, string> = {
  Parcel: 'bg-blue-500',
  Documents: 'bg-violet-500',
  Perishable: 'bg-emerald-500',
}

const RESULT_META: Record<DeliveryResult, { icon: typeof Clock3; tone: string }> = {
  Pending: { icon: Clock3, tone: 'text-neutral-400' },
  Successful: { icon: CheckCircle2, tone: 'text-emerald-600' },
  Failed: { icon: X, tone: 'text-rose-600' },
}

const ALERT_META = {
  urgent: { icon: AlertTriangle, tone: 'bg-amber-50 text-amber-700', labelKey: 'dashboard.insights.alerts.urgentOrders' },
  reschedulings: { icon: RefreshCw, tone: 'bg-blue-50 text-blue-700', labelKey: 'dashboard.insights.alerts.pendingReschedulings' },
  failed: { icon: MapPinOff, tone: 'bg-rose-50 text-rose-700', labelKey: 'dashboard.insights.alerts.failedDeliveries' },
} as const

/** Tarjeta común: mismo borde, padding y jerarquía que el resto del inicio. */
function WidgetCard({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="card-enter rounded-2xl border border-neutral-200 bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-neutral-900">{title}</h2>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  )
}

function WidgetLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-1 text-xs font-medium text-neutral-500 transition-colors hover:text-neutral-900"
    >
      {children} <ArrowRight className="h-3 w-3" />
    </Link>
  )
}

function WidgetSkeleton() {
  return (
    <div className="space-y-2" role="status">
      {[72, 100, 56].map((width) => (
        <div key={width} className="h-4 animate-pulse rounded bg-neutral-100" style={{ width: `${width}%` }} />
      ))}
    </div>
  )
}

function WidgetError({ message }: { message: string }) {
  return <p className="text-sm text-rose-600">{message}</p>
}

/** KPI de tasa de éxito: entregas exitosas sobre intentos resueltos. */
export function SuccessRateCard() {
  const { t } = useTranslation()
  const query = useCenterDeliveryReports()
  const totals = query.data?.reduce(
    (accumulator, report) => ({
      successful: accumulator.successful + report.successfulDeliveries,
      failed: accumulator.failed + report.failedDeliveries,
    }),
    { successful: 0, failed: 0 },
  )
  const attempts = totals ? totals.successful + totals.failed : 0
  const rate = attempts > 0 ? Math.round((totals!.successful / attempts) * 100) : null

  return (
    <StatCard
      label={t('dashboard.insights.kpi.successRate')}
      icon={Target}
      tone="violet"
      loading={query.isPending}
      error={query.isError ? t('dashboard.insights.kpi.noAttempts') : undefined}
      empty={t('dashboard.insights.kpi.noAttempts')}
      value={rate === null ? undefined : `${rate}%`}
    />
  )
}

/** Reparto de pedidos por estado con barra proporcional (solo coordinador). */
export function OrdersStatusWidget() {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? 'es'
  const query = useOrdersByStatus(true)
  const total = query.data ? ORDER_STATUSES.reduce((sum, status) => sum + query.data[status], 0) : 0

  return (
    <WidgetCard
      title={t('dashboard.insights.orders.title')}
      action={<WidgetLink to="/pedidos">{t('dashboard.insights.orders.viewAll')}</WidgetLink>}
    >
      {query.isPending ? (
        <WidgetSkeleton />
      ) : query.isError || !query.data ? (
        <WidgetError message={t('dashboard.insights.orders.error')} />
      ) : total === 0 ? (
        <p className="text-sm text-neutral-500">{t('dashboard.insights.orders.empty')}</p>
      ) : (
        <>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-neutral-100">
            {ORDER_STATUSES.map(
              (status) =>
                query.data[status] > 0 && (
                  <span
                    key={status}
                    className={ORDER_STATUS_TONES[status].bar}
                    style={{ width: `${(query.data[status] / total) * 100}%` }}
                  />
                ),
            )}
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2">
            {ORDER_STATUSES.map((status) => (
              <li key={status} className="flex items-center gap-2 text-sm">
                <span className={`h-2 w-2 shrink-0 rounded-full ${ORDER_STATUS_TONES[status].dot}`} />
                <span className="text-neutral-500">{t(`orders.statuses.${status}`)}</span>
                <span className="ml-auto font-semibold text-neutral-900">
                  {query.data[status].toLocaleString(locale)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </WidgetCard>
  )
}

/** Pedidos urgentes que siguen pendientes, con fecha límite (solo coordinador). */
export function UrgentOrdersWidget() {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? 'es'
  const query = useUrgentPendingOrders(true)
  const formatDeadline = (value: string) =>
    new Date(value).toLocaleString(locale, {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })

  return (
    <WidgetCard
      title={t('dashboard.insights.urgent.title')}
      action={<WidgetLink to="/pedidos">{t('dashboard.insights.urgent.viewAll')}</WidgetLink>}
    >
      {query.isPending ? (
        <WidgetSkeleton />
      ) : query.isError || !query.data ? (
        <WidgetError message={t('dashboard.insights.urgent.error')} />
      ) : query.data.totalCount === 0 ? (
        <p className="flex items-center gap-2 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4" /> {t('dashboard.insights.urgent.empty')}
        </p>
      ) : (
        <>
          <p className="text-3xl font-semibold tracking-tight text-neutral-900">
            {query.data.totalCount.toLocaleString(locale)}
          </p>
          <p className="text-sm text-neutral-500">{t('dashboard.insights.urgent.subtitle')}</p>
          <ul className="mt-4 space-y-2">
            {query.data.items.map((order) => (
              <li
                key={order.id}
                className="flex items-start gap-3 rounded-xl border border-neutral-100 bg-neutral-50 px-3 py-2"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-neutral-800">{order.description}</p>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    {t('dashboard.insights.urgent.deadline', { date: formatDeadline(order.deadlineAt) })} ·{' '}
                    {order.centerName}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          {query.data.totalCount > query.data.items.length && (
            <p className="mt-2 text-xs text-neutral-500">
              {t('dashboard.insights.urgent.more', {
                count: query.data.totalCount - query.data.items.length,
              })}
            </p>
          )}
        </>
      )}
    </WidgetCard>
  )
}

/** Reparto por tipo de entrega (solo coordinador). */
export function DeliveryTypesWidget() {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? 'es'
  const query = useDeliveryTypes(true)
  const total = query.data ? DELIVERY_TYPES.reduce((sum, type) => sum + query.data[type], 0) : 0

  return (
    <WidgetCard
      title={t('dashboard.insights.deliveryTypes.title')}
      action={<WidgetLink to="/pedidos">{t('dashboard.insights.deliveryTypes.viewAll')}</WidgetLink>}
    >
      {query.isPending ? (
        <WidgetSkeleton />
      ) : query.isError || !query.data ? (
        <WidgetError message={t('dashboard.insights.deliveryTypes.error')} />
      ) : total === 0 ? (
        <p className="text-sm text-neutral-500">{t('dashboard.insights.deliveryTypes.empty')}</p>
      ) : (
        <ul className="space-y-3">
          {DELIVERY_TYPES.map((type) => (
            <li key={type}>
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="flex items-center gap-2 text-neutral-600">
                  <Package className="h-4 w-4 text-neutral-400" />
                  {t(`orders.types.${type}`)}
                </span>
                <span className="font-semibold text-neutral-900">{query.data[type].toLocaleString(locale)}</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-neutral-100">
                <span
                  className={`block h-full rounded-full ${DELIVERY_TYPE_TONES[type]}`}
                  style={{ width: `${(query.data[type] / total) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </WidgetCard>
  )
}

/** Pedidos pendientes con la fecha límite más cercana (solo coordinador). */
export function DeadlineRiskWidget() {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? 'es'
  const query = usePendingDeadlines(true)
  // dataUpdatedAt es el instante real de la última carga: contar desde ahí
  // mantiene el cálculo determinista entre renders.
  const now = query.dataUpdatedAt || 0
  const daysLeft = (value: string) => Math.ceil((new Date(value).getTime() - now) / 86_400_000)

  return (
    <WidgetCard
      title={t('dashboard.insights.deadlines.title')}
      action={<WidgetLink to="/pedidos">{t('dashboard.insights.deadlines.viewAll')}</WidgetLink>}
    >
      {query.isPending ? (
        <WidgetSkeleton />
      ) : query.isError || !query.data ? (
        <WidgetError message={t('dashboard.insights.deadlines.error')} />
      ) : query.data.items.length === 0 ? (
        <p className="text-sm text-neutral-500">{t('dashboard.insights.deadlines.empty')}</p>
      ) : (
        <ul className="space-y-2">
          {query.data.items.map((order) => {
            const days = daysLeft(order.deadlineAt)
            const tone =
              days < 0 ? 'bg-rose-50 text-rose-700' : days === 0 ? 'bg-amber-50 text-amber-700' : 'bg-neutral-100 text-neutral-600'
            return (
              <li key={order.id} className="flex items-center gap-3 rounded-xl border border-neutral-100 px-3 py-2">
                <CalendarClock className="h-4 w-4 shrink-0 text-neutral-400" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-neutral-800">{order.description}</p>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    {new Date(order.deadlineAt).toLocaleString(locale, {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    · {order.centerName}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${tone}`}>
                  {days < 0
                    ? t('dashboard.insights.deadlines.overdue')
                    : days === 0
                      ? t('dashboard.insights.deadlines.today')
                      : t('dashboard.insights.deadlines.days', { days })}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </WidgetCard>
  )
}

/** Rutas visibles por estado (todos los roles). */
export function RoutesOverviewWidget() {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? 'es'
  const query = useRoutesOverview()
  const total = query.data ? ROUTE_STATUSES.reduce((sum, status) => sum + query.data.byStatus[status], 0) : 0

  return (
    <WidgetCard
      title={t('dashboard.insights.routes.title')}
      action={<WidgetLink to="/rutas">{t('dashboard.insights.routes.viewAll')}</WidgetLink>}
    >
      {query.isPending ? (
        <WidgetSkeleton />
      ) : query.isError || !query.data ? (
        <WidgetError message={t('dashboard.insights.routes.error')} />
      ) : total === 0 ? (
        <p className="text-sm text-neutral-500">{t('dashboard.insights.routes.empty')}</p>
      ) : (
        <>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-neutral-100">
            {ROUTE_STATUSES.map(
              (status) =>
                query.data.byStatus[status] > 0 && (
                  <span
                    key={status}
                    className={ROUTE_STATUS_TONES[status].bar}
                    style={{ width: `${(query.data.byStatus[status] / total) * 100}%` }}
                  />
                ),
            )}
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2">
            {ROUTE_STATUSES.map((status) => (
              <li key={status} className="flex items-center gap-2 text-sm">
                <span className={`h-2 w-2 shrink-0 rounded-full ${ROUTE_STATUS_TONES[status].dot}`} />
                <span className="text-neutral-500">{t(`routes.states.${status}`)}</span>
                <span className="ml-auto font-semibold text-neutral-900">
                  {query.data.byStatus[status].toLocaleString(locale)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </WidgetCard>
  )
}

/** Actividad de rutas de los últimos 7 días como mini gráfico de barras. */
export function WeeklyRoutesWidget() {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? 'es'
  const query = useRoutesOverview()
  const trend = query.data?.trend ?? []
  const total = trend.reduce((sum, day) => sum + day.count, 0)
  const max = Math.max(1, ...trend.map((day) => day.count))

  return (
    <WidgetCard title={t('dashboard.insights.weekly.title')}>
      {query.isPending ? (
        <WidgetSkeleton />
      ) : query.isError ? (
        <WidgetError message={t('dashboard.insights.weekly.error')} />
      ) : total === 0 ? (
        <p className="text-sm text-neutral-500">{t('dashboard.insights.weekly.empty')}</p>
      ) : (
        <>
          <div className="flex h-28 items-end justify-between gap-2">
            {trend.map((day) => (
              <div key={day.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="text-[10px] font-medium text-neutral-500">{day.count > 0 ? day.count : ''}</span>
                <div
                  className="w-full rounded-t-md bg-neutral-800/80 dark:bg-neutral-300/80"
                  style={{ height: `${Math.max(4, (day.count / max) * 80)}px` }}
                  title={t('dashboard.insights.weekly.day', {
                    date: new Date(day.iso).toLocaleDateString(locale, { weekday: 'long', day: 'numeric' }),
                    count: day.count,
                  })}
                />
                <span className="text-[10px] capitalize text-neutral-500">
                  {new Date(day.iso).toLocaleDateString(locale, { weekday: 'short' })}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-neutral-500">
            {t('dashboard.insights.weekly.total', { count: total.toLocaleString(locale) })}
          </p>
        </>
      )}
    </WidgetCard>
  )
}

/** Solicitudes de reprogramación agrupadas por estado (todos los roles). */
export function ReschedulingsWidget() {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? 'es'
  const query = useReschedulingSummary()
  const open = query.data ? query.data.pending + query.data.inProgress : 0
  const pills = query.data
    ? [
        { key: 'Pending', value: query.data.pending, tone: 'bg-amber-50 text-amber-700' },
        { key: 'InProgress', value: query.data.inProgress, tone: 'bg-blue-50 text-blue-700' },
        { key: 'Resolved', value: query.data.resolved, tone: 'bg-emerald-50 text-emerald-700' },
      ]
    : []

  return (
    <WidgetCard
      title={t('dashboard.insights.reschedulings.title')}
      action={
        <WidgetLink to="/reprogramaciones">{t('dashboard.insights.reschedulings.viewAll')}</WidgetLink>
      }
    >
      {query.isPending ? (
        <WidgetSkeleton />
      ) : query.isError || !query.data ? (
        <WidgetError message={t('dashboard.insights.reschedulings.error')} />
      ) : (
        <>
          <div className="flex items-end gap-2">
            <p className="text-3xl font-semibold tracking-tight text-neutral-900">
              {open.toLocaleString(locale)}
            </p>
            <p className="pb-1 text-sm text-neutral-500">{t('dashboard.insights.reschedulings.open')}</p>
          </div>
          <ul className="mt-4 grid grid-cols-3 gap-2">
            {pills.map(({ key, value, tone }) => (
              <li key={key} className={`rounded-xl px-2 py-2 text-center ${tone}`}>
                <p className="text-lg font-semibold">{value.toLocaleString(locale)}</p>
                <p className="text-[11px] font-medium">{t(`reschedulings.status.${key}`)}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </WidgetCard>
  )
}

/** Entregas por centro con tasa de éxito (todos los roles, filtrado por backend). */
export function CenterReportsWidget() {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? 'es'
  const query = useCenterDeliveryReports()

  return (
    <WidgetCard title={t('dashboard.insights.centers.title')}>
      {query.isPending ? (
        <WidgetSkeleton />
      ) : query.isError || !query.data ? (
        <WidgetError message={t('dashboard.insights.centers.error')} />
      ) : query.data.length === 0 ? (
        <p className="text-sm text-neutral-500">{t('dashboard.insights.centers.empty')}</p>
      ) : (
        <ul className="max-h-72 space-y-3 overflow-y-auto pr-1">
          {query.data.map((report) => {
            const total =
              report.successfulDeliveries + report.failedDeliveries + report.pendingDeliveries
            const rate = total > 0 ? Math.round((report.successfulDeliveries / total) * 100) : 0
            return (
              <li key={report.distributionCenterId} className="rounded-xl border border-neutral-100 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-medium text-neutral-800">{report.centerName}</p>
                  <span className="shrink-0 text-xs font-medium text-neutral-500">
                    {t('dashboard.insights.centers.successRate', { rate })}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-100">
                  <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${rate}%` }} />
                </div>
                <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-neutral-500">
                  <span>
                    {t('dashboard.insights.centers.successful')}:{' '}
                    <strong className="text-emerald-700">
                      {report.successfulDeliveries.toLocaleString(locale)}
                    </strong>
                  </span>
                  <span>
                    {t('dashboard.insights.centers.failed')}:{' '}
                    <strong className="text-rose-700">{report.failedDeliveries.toLocaleString(locale)}</strong>
                  </span>
                  <span>
                    {t('dashboard.insights.centers.pending')}:{' '}
                    <strong className="text-neutral-800">{report.pendingDeliveries.toLocaleString(locale)}</strong>
                  </span>
                </p>
              </li>
            )
          })}
        </ul>
      )}
    </WidgetCard>
  )
}

/** Gráfico compacto de un reporte analítico del backend. */
function ReportWidget({ reportId, titleKey }: { reportId: ReportId; titleKey: string }) {
  const { t } = useTranslation()
  const query = useReport(reportId, true)

  return (
    <WidgetCard
      title={t(titleKey)}
      action={<WidgetLink to="/reportes">{t('dashboard.insights.reports.viewAll')}</WidgetLink>}
    >
      {query.isPending ? (
        <WidgetSkeleton />
      ) : query.isError || !query.data ? (
        <WidgetError message={t('dashboard.insights.reports.error')} />
      ) : query.data.rows.length === 0 ? (
        <p className="text-sm text-neutral-500">{t('dashboard.insights.reports.empty')}</p>
      ) : (
        <ReportChart
          columns={query.data.columns}
          rows={query.data.rows}
          title={query.data.title}
          height={220}
        />
      )}
    </WidgetCard>
  )
}

/** Desempeño por repartidor (reporte RI-04). */
export function DeliveryPerformanceWidget() {
  return <ReportWidget reportId="delivery-performance" titleKey="dashboard.insights.performance.title" />
}

/** Correlación prioridad ↔ tiempo de entrega (reporte RI-06). */
export function PriorityCorrelationWidget() {
  return <ReportWidget reportId="priority-correlation" titleKey="dashboard.insights.correlation.title" />
}

/** Ruta asignada del repartidor con progreso, paradas y mapa. */
export function TodayRouteWidget() {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? 'es'
  const { routes, map } = useTodayRoute(true)
  const route = routes.data?.[0]
  const total = route?.stops.length ?? 0
  const done = route?.stops.filter((stop) => stop.result !== 'Pending').length ?? 0

  return (
    <WidgetCard
      title={t('dashboard.insights.todayRoute.title')}
      action={<WidgetLink to="/rutas">{t('dashboard.insights.todayRoute.viewAll')}</WidgetLink>}
    >
      {routes.isPending ? (
        <WidgetSkeleton />
      ) : routes.isError ? (
        <WidgetError message={t('dashboard.insights.todayRoute.error')} />
      ) : !route ? (
        <p className="flex items-center gap-2 text-sm text-neutral-500">
          <Truck className="h-4 w-4" /> {t('dashboard.insights.todayRoute.empty')}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium text-neutral-900">
                {t('dashboard.insights.todayRoute.route', { id: route.routeId })} · {route.centerName}
              </p>
              <p className="mt-0.5 text-xs text-neutral-500">
                {new Date(route.scheduledDate).toLocaleDateString(locale, {
                  day: 'numeric',
                  month: 'long',
                })}
              </p>
            </div>
            <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-600">
              {t('dashboard.insights.todayRoute.progress', { done, total })}
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-100">
            <span
              className="block h-full rounded-full bg-emerald-500"
              style={{ width: `${total > 0 ? (done / total) * 100 : 0}%` }}
            />
          </div>
          <ul className="mt-3 max-h-40 space-y-1 overflow-y-auto text-sm">
            {route.stops.map((stop) => {
              const meta = RESULT_META[stop.result]
              const Icon = meta.icon
              return (
                <li key={stop.orderId} className="flex items-center gap-2 rounded-lg px-1 py-1">
                  <Icon className={`h-4 w-4 shrink-0 ${meta.tone}`} />
                  <span className="min-w-0 flex-1 truncate text-neutral-700">{stop.description}</span>
                  <span className="shrink-0 text-xs text-neutral-400">{stop.zoneName}</span>
                </li>
              )
            })}
          </ul>
          {map.data && (
            <div className="mt-3 overflow-hidden rounded-xl">
              <Suspense fallback={<div className="h-56 animate-pulse rounded-xl bg-neutral-100" />}>
                <RouteMap data={map.data} height={220} />
              </Suspense>
            </div>
          )}
        </>
      )}
    </WidgetCard>
  )
}

/** Historial reciente combinando rutas creadas y reprogramaciones solicitadas. */
export function ActivityTimelineWidget() {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? 'es'
  const { events, isLoading, isError } = useActivityFeed()

  return (
    <WidgetCard title={t('dashboard.insights.activity.title')}>
      {isLoading ? (
        <WidgetSkeleton />
      ) : isError ? (
        <WidgetError message={t('dashboard.insights.activity.error')} />
      ) : events.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-neutral-500">
          <Activity className="h-4 w-4" /> {t('dashboard.insights.activity.empty')}
        </p>
      ) : (
        <ol className="space-y-3">
          {events.map((event) => (
            <li key={event.id} className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-500">
                {event.kind === 'route' ? <RouteIcon className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-neutral-800">
                  {event.kind === 'route'
                    ? t('dashboard.insights.activity.route', { id: event.refId })
                    : t('dashboard.insights.activity.rescheduling', { id: event.refId })}
                </p>
                <p className="text-xs text-neutral-500">
                  {new Date(event.at).toLocaleString(locale, {
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}{' '}
                  ·{' '}
                  {event.kind === 'route'
                    ? t(`routes.states.${event.status}`, { defaultValue: event.status })
                    : t(`reschedulings.status.${event.status}`, { defaultValue: event.status })}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </WidgetCard>
  )
}

/**
 * Alertas que cruzan las fuentes anteriores: urgentes sin ruta, reprogramaciones
 * abiertas y entregas fallidas. Cada alerta enlaza a la sección donde se resuelve.
 */
export function AlertsWidget({ role }: { role?: UserRole }) {
  const { t } = useTranslation()
  const { items, loading, allFailed } = useDashboardAlerts(role)

  return (
    <WidgetCard title={t('dashboard.insights.alerts.title')}>
      {loading && items.length === 0 ? (
        <WidgetSkeleton />
      ) : allFailed ? (
        <WidgetError message={t('dashboard.insights.alerts.error')} />
      ) : items.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4" /> {t('dashboard.insights.alerts.none')}
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map(({ key, to, count }) => {
            const meta = ALERT_META[key]
            const Icon = meta.icon
            return (
              <li key={key}>
                <Link
                  to={to}
                  className="lift-3d flex items-center gap-3 rounded-xl border border-neutral-200 p-3 transition-colors hover:border-neutral-300 hover:bg-neutral-50"
                >
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${meta.tone}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-semibold leading-tight text-neutral-900">{count}</span>
                    <span className="block truncate text-xs text-neutral-500">{t(meta.labelKey)}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-neutral-400" />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </WidgetCard>
  )
}

/** Campana del hero: mismo pulso que las alertas, en un desplegable. */
export function NotificationsBell({ role }: { role?: UserRole }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const { items, loading } = useDashboardAlerts(role)
  const { unseen, markSeen } = useSeenAlerts()
  // El menú solo muestra lo pendiente: lo ya abierto no vuelve a salir.
  const pendingItems = items
    .map((item) => ({ ...item, pending: unseen(item.key, item.count) }))
    .filter((item) => item.pending > 0)
  const total = pendingItems.reduce((sum, item) => sum + item.pending, 0)

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    const onClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onClick)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onClick)
    }
  }, [open])

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={t('dashboard.insights.notifications.title')}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="press-3d relative flex h-9 w-9 items-center justify-center rounded-full border border-neutral-200 bg-white/70 text-neutral-600 backdrop-blur transition-colors hover:bg-white hover:text-neutral-900 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
      >
        <Bell className="h-4 w-4" />
        {total > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-semibold text-white">
            {total}
          </span>
        )}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={t('dashboard.insights.notifications.title')}
          className="absolute right-0 top-11 z-20 w-72 rounded-2xl border border-neutral-200 bg-white p-2 shadow-xl"
        >
          <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
            {t('dashboard.insights.notifications.title')}
          </p>
          {pendingItems.length === 0 ? (
            <p className="px-2 py-3 text-sm text-neutral-500">
              {loading ? t('dashboard.insights.notifications.loading') : t('dashboard.insights.notifications.empty')}
            </p>
          ) : (
            <ul>
              {pendingItems.map((item) => {
                const meta = ALERT_META[item.key]
                const Icon = meta.icon
                return (
                  <li key={item.key}>
                    <Link
                      to={item.to}
                      onClick={() => {
                        markSeen(item.key, item.count)
                        setOpen(false)
                      }}
                      className="flex items-center gap-2 rounded-xl px-2 py-2 text-sm hover:bg-neutral-50"
                    >
                      <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${meta.tone}`}>
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <span className="flex-1 text-neutral-700">{t(meta.labelKey)}</span>
                      <span className="font-semibold text-neutral-900">{item.pending}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

/** Tarjeta de sesión enriquecida con acceso directo al perfil. */
export function SessionCard() {
  const { t } = useTranslation()
  const { user } = useAuth()

  if (!user) return null

  const initials = user.name
    .split(' ')
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()

  return (
    <section
      aria-label={t('dashboard.insights.session.title')}
      className="card-enter rounded-2xl border border-neutral-200 bg-white p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-sm font-semibold text-white">
            {initials}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-neutral-900">{user.name}</p>
            <p className="truncate text-xs text-neutral-500">{user.email}</p>
            <p className="mt-1 inline-flex rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-600">
              {t(ROLE_LABEL_KEYS[user.role])}
            </p>
          </div>
        </div>
        <Link
          to="/perfil"
          className="press-3d inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-1.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50"
        >
          {t('dashboard.insights.session.profile')} <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </section>
  )
}
