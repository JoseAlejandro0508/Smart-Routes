// Widgets de rutas: panorama por estado, actividad semanal y ruta del día.
import { lazy, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, Clock3, Truck, X } from 'lucide-react'
import type { DeliveryResult } from '../../../api/deliveries.api'
import type { RouteStatus } from '../../../api/routes.api'
import { useRoutesOverview, useTodayRoute } from '../useDashboardInsights'
import { WidgetCard, WidgetError, WidgetLink, WidgetSkeleton } from './widgetPrimitives'

// El mapa arrastra Leaflet: se carga solo cuando hay una ruta que dibujar.
const RouteMap = lazy(() =>
  import('../../../components/RouteMap').then((module) => ({ default: module.RouteMap })),
)

const ROUTE_STATUSES: RouteStatus[] = ['PendingApproval', 'Approved', 'Rejected', 'InModification']

const ROUTE_STATUS_TONES: Record<RouteStatus, { bar: string; dot: string }> = {
  PendingApproval: { bar: 'bg-amber-500', dot: 'bg-amber-500' },
  Approved: { bar: 'bg-emerald-500', dot: 'bg-emerald-500' },
  Rejected: { bar: 'bg-rose-500', dot: 'bg-rose-500' },
  InModification: { bar: 'bg-blue-500', dot: 'bg-blue-500' },
}

const RESULT_META: Record<DeliveryResult, { icon: typeof Clock3; tone: string }> = {
  Pending: { icon: Clock3, tone: 'text-neutral-400' },
  Successful: { icon: CheckCircle2, tone: 'text-emerald-600' },
  Failed: { icon: X, tone: 'text-rose-600' },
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
