// Widgets operativos: reprogramaciones, entregas por centro y KPI de éxito.
import { useTranslation } from 'react-i18next'
import { Target } from 'lucide-react'
import { StatCard } from '../../../components/ui/StatCard'
import { useCenterDeliveryReports, useReschedulingSummary } from '../useDashboardInsights'
import { WidgetCard, WidgetError, WidgetLink, WidgetSkeleton } from './widgetPrimitives'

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
