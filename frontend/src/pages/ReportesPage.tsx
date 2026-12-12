import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { BarChart3, Download, FileText, PackageCheck, Table2 } from 'lucide-react'
import { deliveriesApi } from '../api/deliveries.api'
import { backendCapabilities, isBackendPending } from '../api/capabilities'
import { reportsApi, type ReportId } from '../api/reports.api'
import { QueryErrorState } from '../components/ui/QueryErrorState'
import { SortableTable, type SortableRow } from '../components/ui/SortableTable'
import { useAuth } from '../features/auth/AuthProvider'
import { exportElementToPdf } from '../utils/exportPdf'

const ReportChart = lazy(() => import('../components/ui/ReportChart').then((module) => ({ default: module.ReportChart })))

const REPORT_IDS: ReportId[] = [
  'generated-routes',
  'managed-orders',
  'validated-routes',
  'delivery-performance',
  'center-comparison',
  'priority-correlation',
]

/** Página de reportes operativos con vista en tabla/gráfico y exportación a PDF. */
export function ReportesPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [reportId, setReportId] = useState<ReportId>('generated-routes')
  const [view, setView] = useState<'table' | 'chart'>('table')
  const [sortedRows, setSortedRows] = useState<SortableRow[]>([])
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const exportRef = useRef<HTMLDivElement>(null)

  const [filters, setFilters] = useState<Record<string, string>>({})
  const reportsAvailable = backendCapabilities.reports
  const report = useQuery({
    queryKey: ['report', reportId],
    queryFn: () => reportsApi.get(reportId),
    enabled: reportsAvailable,
  })
  const reportsPending = !reportsAvailable || isBackendPending(report.error)
  const canViewDeliveryReports = user?.role === 'Administrator' || user?.role === 'OperationsSupervisor' || user?.role === 'LogisticsCoordinator'
  const deliveryReports = useQuery({
    queryKey: ['delivery-reports-by-center'],
    queryFn: deliveriesApi.getReportsByCenter,
    enabled: canViewDeliveryReports,
    refetchInterval: 30_000,
  })
  const currentLabel = t(`reports.options.${reportId}`)

  const rows = useMemo<SortableRow[]>(
    () => (report.data?.rows ?? []) as SortableRow[],
    [report.data],
  )

  const displayedRows = useMemo(() => {
    let result = rows
    const zone = filters.zone?.trim().toLowerCase()
    const priority = filters.priority?.trim().toLowerCase()
    const center = filters.center?.trim().toLowerCase()
    if (zone) result = result.filter((r) => String(r['Zona'] ?? r['zona'] ?? '').toLowerCase().includes(zone))
    if (priority) result = result.filter((r) => String(r['Prioridad'] ?? r['prioridad'] ?? '').toLowerCase().includes(priority))
    if (center) result = result.filter((r) => String(r['Centro'] ?? r['centro'] ?? '').toLowerCase().includes(center))
    // Todos los datos del backend se muestran; sin corte artificial en el frontend.
    return result
  }, [rows, filters])

  async function handleExport() {
    if (!report.data || !exportRef.current) return
    setExporting(true)
    setExportError('')
    try {
      await exportElementToPdf(exportRef.current, {
        title: report.data.title,
        subtitle: report.data.description,
        filters: [
          t('reports.reportLabel', { label: currentLabel }),
          t('reports.viewLabel', { view: view === 'table' ? t('reports.table') : t('reports.chart') }),
        ],
        filename: `reporte-${reportId}`,
      })
    } catch {
      setExportError(t('reports.exportError'))
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-neutral-500">{t('reports.eyebrow')}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-neutral-900">{t('reports.title')}</h1>
          <p className="mt-1 text-sm text-neutral-500">{t('reports.subtitle')}</p>
        </div>
        {reportsAvailable && report.data && (
          <div className="flex flex-col items-end gap-1">
            <button
              type="button"
              onClick={handleExport}
              disabled={exporting}
              className="inline-flex items-center gap-2 rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-neutral-700 disabled:opacity-60"
            >
              <Download className="h-4 w-4" /> {exporting ? t('reports.exporting') : t('reports.export')}
            </button>
            {exportError && <p role="alert" className="text-xs text-rose-600">{exportError}</p>}
          </div>
        )}
      </header>

      {canViewDeliveryReports && (
        <section className="rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="flex items-center gap-2">
            <PackageCheck className="h-5 w-5 text-neutral-500" />
            <h2 className="font-semibold text-neutral-900">{t('reports.deliveryTitle')}</h2>
          </div>
          <p className="mt-1 text-sm text-neutral-500">{t('reports.deliverySubtitle')}</p>
          {deliveryReports.isPending ? (
            <p className="mt-4 text-sm text-neutral-500">{t('reports.deliveryLoading')}</p>
          ) : deliveryReports.isError ? (
            <div className="mt-4">
              <QueryErrorState message={t('reports.deliveryError')} onRetry={() => deliveryReports.refetch()} />
            </div>
          ) : (deliveryReports.data ?? []).length === 0 ? (
            <p className="mt-4 text-sm text-neutral-500">{t('reports.deliveryEmpty')}</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 text-left text-neutral-500">
                    <th className="px-3 py-2 font-medium">{t('reports.deliveryColumns.center')}</th>
                    <th className="px-3 py-2 font-medium">{t('reports.deliveryColumns.approvedRoutes')}</th>
                    <th className="px-3 py-2 font-medium">{t('reports.deliveryColumns.stops')}</th>
                    <th className="px-3 py-2 font-medium">{t('reports.deliveryColumns.successful')}</th>
                    <th className="px-3 py-2 font-medium">{t('reports.deliveryColumns.failed')}</th>
                    <th className="px-3 py-2 font-medium">{t('reports.deliveryColumns.pending')}</th>
                  </tr>
                </thead>
                <tbody>
                  {(deliveryReports.data ?? []).map((item) => (
                    <tr key={item.distributionCenterId} className="border-b border-neutral-100">
                      <td className="px-3 py-2 font-medium text-neutral-900">{item.centerName}</td>
                      <td className="px-3 py-2">{item.approvedRoutes}</td>
                      <td className="px-3 py-2">{item.totalStops}</td>
                      <td className="px-3 py-2 text-emerald-700">{item.successfulDeliveries}</td>
                      <td className="px-3 py-2 text-rose-700">{item.failedDeliveries}</td>
                      <td className="px-3 py-2 text-amber-700">{item.pendingDeliveries}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {reportsAvailable && !reportsPending && (
        <div className="flex flex-wrap items-end gap-4">
          <label className="block w-full max-w-xl text-sm font-medium text-neutral-700">
            {t('reports.selectReport')}
            <select
              value={reportId}
              onChange={(event) => {
                setReportId(event.target.value as ReportId)
                setSortedRows([])
              }}
              className="mt-1.5 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3.5 outline-none focus:border-neutral-500"
            >
              {REPORT_IDS.map((id) => (
                <option key={id} value={id}>
                  {t(`reports.options.${id}`)}
                </option>
              ))}
            </select>
          </label>

          {report.data && (
            <div className="inline-flex rounded-lg border border-neutral-200 bg-white p-1" role="tablist" aria-label={t('reports.viewTabs')}>
              <button
                type="button"
                role="tab"
                aria-selected={view === 'table'}
                onClick={() => setView('table')}
                className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium ${view === 'table' ? 'bg-neutral-900 text-white' : 'text-neutral-600 hover:bg-neutral-100'}`}
              >
                <Table2 className="h-4 w-4" /> {t('reports.table')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === 'chart'}
                onClick={() => setView('chart')}
                className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium ${view === 'chart' ? 'bg-neutral-900 text-white' : 'text-neutral-600 hover:bg-neutral-100'}`}
              >
                <BarChart3 className="h-4 w-4" /> {t('reports.chart')}
              </button>
            </div>
          )}
        </div>
      )}

      {reportsAvailable && report.data && (
        <div className="grid gap-3 rounded-2xl border border-neutral-200 bg-white p-4 sm:grid-cols-3">
          <label className="text-sm font-medium text-neutral-700">{t('reports.filters.center')}
            <input value={filters.center ?? ''} onChange={(e) => setFilters((f) => ({ ...f, center: e.target.value }))} placeholder={t('reports.filters.centerPlaceholder')} className="mt-1.5 h-10 w-full rounded-lg border border-neutral-200 px-3 font-normal outline-none focus:border-neutral-500" />
          </label>
          <label className="text-sm font-medium text-neutral-700">{t('reports.filters.zone')}
            <input value={filters.zone ?? ''} onChange={(e) => setFilters((f) => ({ ...f, zone: e.target.value }))} placeholder={t('reports.filters.zonePlaceholder')} className="mt-1.5 h-10 w-full rounded-lg border border-neutral-200 px-3 font-normal outline-none focus:border-neutral-500" />
          </label>
          <label className="text-sm font-medium text-neutral-700">{t('reports.filters.priority')}
            <input value={filters.priority ?? ''} onChange={(e) => setFilters((f) => ({ ...f, priority: e.target.value }))} placeholder={t('reports.filters.priorityPlaceholder')} className="mt-1.5 h-10 w-full rounded-lg border border-neutral-200 px-3 font-normal outline-none focus:border-neutral-500" />
          </label>
          <p className="text-xs text-neutral-500 sm:col-span-3">{t('reports.filters.note')}</p>
        </div>
      )}

      {reportsPending ? (
        <div role="status" className="rounded-2xl border border-neutral-200 bg-neutral-50 p-10 text-center">
          <p className="font-semibold text-neutral-900">{t('reports.pendingTitle')}</p>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-neutral-600">{t('reports.pendingBody')}</p>
        </div>
      ) : report.isPending ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-10 text-center text-sm text-neutral-500">
          {t('reports.generating')}
        </div>
      ) : report.isError ? (
        <QueryErrorState message={t('reports.error')} onRetry={() => report.refetch()} />
      ) : report.data ? (
        <div ref={exportRef} className="space-y-6 bg-neutral-50">
          <section className="rounded-2xl border border-neutral-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                  <BarChart3 className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-semibold text-neutral-900">{report.data.title}</h2>
                  <p className="mt-1 text-sm text-neutral-500">{report.data.description}</p>
                </div>
              </div>
              <div className="text-right text-xs text-neutral-500">
                <p>{t('reports.reportLabel', { label: currentLabel })}</p>
                <p>{t('reports.viewLabel', { view: view === 'table' ? t('reports.table') : t('reports.chart') })}</p>
              </div>
            </div>
          </section>

          {/* RI-06: the coefficient, the sample warnings and the causality reminder, in both views. */}
          {reportId === 'priority-correlation' && (
            <section
              role="note"
              className="rounded-2xl border border-blue-200 bg-blue-50 px-5 py-4 text-sm text-blue-900"
            >
              <p className="font-semibold">{t('reports.priority.title')}</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-blue-800">
                <li>{t('reports.priority.spearman')}</li>
                <li>{t('reports.priority.sample')}</li>
                <li>{t('reports.priority.causality')}</li>
              </ul>
            </section>
          )}

          {view === 'chart' ? (
            <section className="rounded-2xl border border-neutral-200 bg-white p-5">
              <p className="mb-4 text-xs font-medium uppercase tracking-wide text-neutral-400">
                {t('reports.visualSummary')}
              </p>
              <Suspense fallback={<p className="py-16 text-center text-sm text-neutral-500" role="status">{t('reports.chartLoading')}</p>}>
                <ReportChart columns={report.data.columns} rows={sortedRows.length ? sortedRows : displayedRows} title={report.data.title} />
              </Suspense>
            </section>
          ) : (
            <section className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
              <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
                <p className="text-sm text-neutral-500">{t('reports.rows', { count: sortedRows.length || displayedRows.length })}</p>
                <FileText className="h-5 w-5 text-neutral-400" />
              </div>
              <SortableTable
                key={`${reportId}-${JSON.stringify(filters)}`}
                columns={report.data.columns}
                rows={displayedRows}
                onRowsChange={setSortedRows}
              />
            </section>
          )}
        </div>
      ) : null}
    </div>
  )
}
