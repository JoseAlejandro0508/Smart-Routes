// Widgets de pedidos: estado, urgentes, tipos de entrega y fechas límite.
import { useTranslation } from 'react-i18next'
import { AlertTriangle, CalendarClock, CheckCircle2, Package } from 'lucide-react'
import type { DeliveryType, OrderStatus } from '../../../api/orders.api'
import {
  useDeliveryTypes,
  useOrdersByStatus,
  usePendingDeadlines,
  useUrgentPendingOrders,
} from '../useDashboardInsights'
import { WidgetCard, WidgetError, WidgetLink, WidgetSkeleton } from './widgetPrimitives'

const ORDER_STATUSES: OrderStatus[] = ['Pending', 'InRoute', 'Delivered', 'Returned']
const DELIVERY_TYPES: DeliveryType[] = ['Parcel', 'Documents', 'Perishable']

const ORDER_STATUS_TONES: Record<OrderStatus, { bar: string; dot: string }> = {
  Pending: { bar: 'bg-blue-500', dot: 'bg-blue-500' },
  InRoute: { bar: 'bg-amber-500', dot: 'bg-amber-500' },
  Delivered: { bar: 'bg-emerald-500', dot: 'bg-emerald-500' },
  Returned: { bar: 'bg-rose-500', dot: 'bg-rose-500' },
}

const DELIVERY_TYPE_TONES: Record<DeliveryType, string> = {
  Parcel: 'bg-blue-500',
  Documents: 'bg-violet-500',
  Perishable: 'bg-emerald-500',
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
