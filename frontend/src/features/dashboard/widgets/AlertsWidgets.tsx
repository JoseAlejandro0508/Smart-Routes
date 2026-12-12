// Alertas del inicio y campana de notificaciones: cruzan urgentes, reprogramaciones
// abiertas y entregas fallidas. Cada alerta enlaza a la sección donde se resuelve.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, ArrowRight, Bell, CheckCircle2, MapPinOff, RefreshCw } from 'lucide-react'
import type { UserRole } from '../../../api/auth.api'
import { useDashboardAlerts } from '../useDashboardInsights'
import { useSeenAlerts } from '../useSeenAlerts'
import { WidgetCard, WidgetError, WidgetSkeleton } from './widgetPrimitives'

const ALERT_META = {
  urgent: { icon: AlertTriangle, tone: 'bg-amber-50 text-amber-700', labelKey: 'dashboard.insights.alerts.urgentOrders' },
  reschedulings: { icon: RefreshCw, tone: 'bg-blue-50 text-blue-700', labelKey: 'dashboard.insights.alerts.pendingReschedulings' },
  failed: { icon: MapPinOff, tone: 'bg-rose-50 text-rose-700', labelKey: 'dashboard.insights.alerts.failedDeliveries' },
} as const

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
