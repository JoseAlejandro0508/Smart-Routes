// Pantalla del banco de pedidos: orquesta listado, filtros, paginación, alta y clasificación.
// Cada pieza vive en su propio componente bajo features/orders.
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Plus, X } from 'lucide-react'
import { centersApi } from '../api/centers.api'
import { ordersApi, type ListOrdersParams } from '../api/orders.api'
import { useAuth } from '../features/auth/AuthProvider'
import { OrderClassifyPanel } from '../features/orders/OrderClassifyPanel'
import { OrderCreateForm } from '../features/orders/OrderCreateForm'
import { OrdersPagination } from '../features/orders/OrdersPagination'
import { OrdersTable } from '../features/orders/OrdersTable'
import { OrdersToolbar } from '../features/orders/OrdersToolbar'

export function PedidosPage() {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? 'es'
  const { user } = useAuth()
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<ListOrdersParams>({ pageNumber: 1, pageSize: 20 })
  const [formOpen, setFormOpen] = useState(false)
  const [classifyingOrderId, setClassifyingOrderId] = useState<number | null>(null)

  const orders = useQuery({
    queryKey: ['orders', filters],
    queryFn: () => ordersApi.list(filters),
  })
  const zones = useQuery({ queryKey: ['zones'], queryFn: centersApi.listZones })

  const filteredOrders = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return orders.data?.items ?? []
    return (orders.data?.items ?? []).filter((order) =>
      `${order.description} ${order.address} ${order.zoneName}`.toLowerCase().includes(term),
    )
  }, [orders.data?.items, search])

  function updateFilter<K extends keyof ListOrdersParams>(key: K, value: ListOrdersParams[K]) {
    setFilters((current) => ({ ...current, [key]: value, pageNumber: 1 }))
  }

  const totalPages = orders.data ? Math.max(1, Math.ceil(orders.data.totalCount / orders.data.pageSize)) : 1
  const currentPage = orders.data?.pageNumber ?? filters.pageNumber ?? 1

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-neutral-500">{t('orders.eyebrow')}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-neutral-900">{t('orders.title')}</h1>
          <p className="mt-1 text-sm text-neutral-500">{t('orders.subtitle')}</p>
        </div>
        {user?.role === 'LogisticsCoordinator' && (
          <button
            type="button"
            onClick={() => setFormOpen((open) => !open)}
            className="inline-flex items-center gap-2 rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-neutral-700"
          >
            {formOpen ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {formOpen ? t('orders.closeForm') : t('orders.new')}
          </button>
        )}
      </header>

      {formOpen && <OrderCreateForm onClose={() => setFormOpen(false)} />}

      <section className="rounded-2xl border border-neutral-200 bg-white">
        <OrdersToolbar
          search={search}
          onSearchChange={setSearch}
          filters={filters}
          onFilterChange={updateFilter}
          zones={zones.data ?? []}
          zonesError={zones.isError}
          onRetryZones={() => zones.refetch()}
        />

        {orders.isPending ? (
          <div className="p-8 text-center text-sm text-neutral-500">{t('orders.loading')}</div>
        ) : orders.isError ? (
          <div className="p-8 text-center" role="alert">
            <p className="text-sm text-rose-600">{t('orders.error')}</p>
            <button type="button" onClick={() => orders.refetch()} className="mt-3 rounded-lg border border-neutral-200 px-3 py-1.5 text-sm font-medium hover:bg-neutral-50">{t('orders.retry')}</button>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-8 text-center text-sm text-neutral-500">{t('orders.empty')}</div>
        ) : (
          <>
            <OrdersTable
              orders={filteredOrders}
              locale={locale}
              canClassify={user?.role === 'LogisticsCoordinator'}
              onClassify={(orderId) => setClassifyingOrderId(orderId)}
            />

            {classifyingOrderId !== null && (
              <OrderClassifyPanel orderId={classifyingOrderId} onClose={() => setClassifyingOrderId(null)} />
            )}

            <OrdersPagination
              totalCount={orders.data?.totalCount ?? 0}
              page={currentPage}
              totalPages={totalPages}
              onPrevious={() => setFilters((current) => ({ ...current, pageNumber: currentPage - 1 }))}
              onNext={() => setFilters((current) => ({ ...current, pageNumber: currentPage + 1 }))}
            />
          </>
        )}
      </section>
    </div>
  )
}
