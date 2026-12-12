// Historial reciente combinando rutas creadas y reprogramaciones solicitadas.
import { useTranslation } from 'react-i18next'
import { Activity, RefreshCw, Route as RouteIcon } from 'lucide-react'
import { useActivityFeed } from '../useDashboardInsights'
import { WidgetCard, WidgetError, WidgetSkeleton } from './widgetPrimitives'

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
