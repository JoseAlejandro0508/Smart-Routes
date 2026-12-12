// Widgets que resumen un reporte analítico del backend.
import { useTranslation } from 'react-i18next'
import type { ReportId } from '../../../api/reports.api'
import { ReportChart } from '../../../components/ui/ReportChart'
import { useReport } from '../useDashboardInsights'
import { WidgetCard, WidgetError, WidgetLink, WidgetSkeleton } from './widgetPrimitives'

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
