import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Filter, Package, Plus, Search, X } from 'lucide-react'
import { centersApi } from '../api/centers.api'
import { getApiErrorMessage } from '../api/http'
import {
  ordersApi,
  type CreateOrderPayload,
  type DeliveryType,
  type ListOrdersParams,
  type Order,
  type OrderPriority,
  type OrderStatus,
} from '../api/orders.api'
import { StopSelector } from '../components/ui/StopSelector'
import { PrimaryButton } from '../components/ui/PrimaryButton'
import { TextField } from '../components/ui/TextField'
import { useToast } from '../components/ui/Toast'
import { orderSchema, type OrderValues } from '../features/orders/schemas'
import { useAuth } from '../features/auth/AuthProvider'

const typeLabels: Record<DeliveryType, string> = {
  Parcel: 'Paquetería',
  Documents: 'Documentos',
  Perishable: 'Perecederos',
}
const priorityLabels: Record<OrderPriority, string> = { Low: 'Baja', Medium: 'Media', Urgent: 'Urgente' }
const statusLabels: Record<OrderStatus, string> = {
  Pending: 'Pendiente',
  InRoute: 'En ruta',
  Delivered: 'Entregado',
  Returned: 'Devuelto',
}

function PriorityBadge({ priority }: { priority: OrderPriority }) {
  const tone =
    priority === 'Urgent'
      ? 'bg-rose-50 text-rose-700'
      : priority === 'Medium'
        ? 'bg-amber-50 text-amber-700'
        : 'bg-neutral-100 text-neutral-600'
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${tone}`}>{priorityLabels[priority]}</span>
}

/** Pantalla del banco de pedidos: listado, filtros, paginación y alta de pedidos. */
export function PedidosPage() {
  const { user } = useAuth()
  const notify = useToast()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<ListOrdersParams>({ pageNumber: 1, pageSize: 20 })
  const [formOpen, setFormOpen] = useState(false)
  const [formError, setFormError] = useState('')
  const [newStop, setNewStop] = useState(false)

  const orders = useQuery({
    queryKey: ['orders', filters],
    queryFn: () => ordersApi.list(filters),
  })
  const centers = useQuery({ queryKey: ['my-centers'], queryFn: centersApi.listMine, enabled: user?.role === 'LogisticsCoordinator' })
  const zones = useQuery({ queryKey: ['zones'], queryFn: centersApi.listZones })

  const form = useForm<OrderValues>({
    resolver: zodResolver(orderSchema),
    defaultValues: {
      description: '',
      deliveryType: 'Parcel',
      priority: 'Medium',
      weightKg: 1,
      entryDate: new Date().toISOString().slice(0, 10),
      deadlineAt: '',
      distributionCenterId: 0,
      stopId: undefined,
      stopAddress: '',
      stopZoneId: undefined,
      stopZoneName: '',
    },
  })

  const createOrder = useMutation({
    mutationFn: (payload: CreateOrderPayload) => ordersApi.create(payload),
    onSuccess: async () => {
      notify('Pedido registrado correctamente')
      await queryClient.invalidateQueries({ queryKey: ['orders'] })
      form.reset({
        description: '',
        deliveryType: 'Parcel',
        priority: 'Medium',
        weightKg: 1,
        entryDate: new Date().toISOString().slice(0, 10),
        deadlineAt: '',
        distributionCenterId: 0,
        stopId: undefined,
        stopAddress: '',
        stopZoneId: undefined,
        stopZoneName: '',
      })
      setFormError('')
      setFormOpen(false)
    },
    onError: (error) => {
      const status = (error as { response?: { status?: number } } | undefined)?.response?.status
      if (status === 409) {
        setFormError('Ya existe un pedido con datos equivalentes en el mismo centro. Revisa la información sin perder lo escrito.')
        return
      }
      setFormError(getApiErrorMessage(error, 'No se pudo registrar el pedido.'))
    },
  })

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

  function submitOrder(values: OrderValues) {
    setFormError('')
    const payload: CreateOrderPayload = {
      description: values.description.trim(),
      deliveryType: values.deliveryType,
      priority: values.priority,
      weightKg: values.weightKg,
      entryDate: values.entryDate,
      deadlineAt: values.deadlineAt,
      distributionCenterId: values.distributionCenterId,
      ...(newStop
        ? { stop: { address: values.stopAddress!.trim(), zoneId: values.stopZoneId! } }
        : { stopId: values.stopId }),
    }
    createOrder.mutate(payload)
  }

  const totalPages = orders.data ? Math.max(1, Math.ceil(orders.data.totalCount / orders.data.pageSize)) : 1
  const currentPage = orders.data?.pageNumber ?? filters.pageNumber ?? 1

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-neutral-500">Operación</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-neutral-900">Banco de pedidos</h1>
          <p className="mt-1 text-sm text-neutral-500">
            Consulta, filtra y registra pedidos para la generación de rutas.
          </p>
        </div>
        {user?.role === 'LogisticsCoordinator' && (
          <button
            type="button"
            onClick={() => setFormOpen((open) => !open)}
            className="inline-flex items-center gap-2 rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-neutral-700"
          >
            {formOpen ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {formOpen ? 'Cerrar formulario' : 'Nuevo pedido'}
          </button>
        )}
      </header>

      {formOpen && (
        <form onSubmit={form.handleSubmit(submitOrder)} className="rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="mb-5 flex items-center gap-2">
            <Package className="h-5 w-5 text-neutral-500" />
            <h2 className="font-semibold text-neutral-900">Registrar pedido</h2>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2"><TextField label="Descripción" error={form.formState.errors.description} placeholder="Ej. Paquete de repuestos" {...form.register('description')} /></div>

            <label className="text-sm font-medium text-neutral-700">
              Tipo de entrega
              <select
                {...form.register('deliveryType')}
                className="mt-1.5 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3.5 font-normal outline-none focus:border-neutral-500"
              >
                {Object.entries(typeLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm font-medium text-neutral-700">
              Prioridad
              <select
                {...form.register('priority')}
                className="mt-1.5 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3.5 font-normal outline-none focus:border-neutral-500"
              >
                {Object.entries(priorityLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <TextField label="Peso (kg)" type="number" min="0.1" step="0.1" error={form.formState.errors.weightKg} {...form.register('weightKg', { valueAsNumber: true })} />

            <TextField label="Fecha de ingreso" type="date" error={form.formState.errors.entryDate} {...form.register('entryDate')} />

            <TextField label="Fecha límite" type="datetime-local" error={form.formState.errors.deadlineAt} {...form.register('deadlineAt')} />

            <label className="text-sm font-medium text-neutral-700">
              Centro de distribución
              <select
                {...form.register('distributionCenterId', { valueAsNumber: true })}
                disabled={centers.isPending || centers.isError || !centers.data?.length}
                aria-invalid={Boolean(form.formState.errors.distributionCenterId)}
                aria-describedby={form.formState.errors.distributionCenterId ? 'order-center-error' : undefined}
                className="mt-1.5 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3.5 font-normal outline-none focus:border-neutral-500 disabled:bg-neutral-50"
              >
                <option value="">{centers.isPending ? 'Cargando centros…' : centers.isError ? 'Centros no disponibles para este rol' : 'Selecciona un centro'}</option>
                {(centers.data ?? []).map((center) => <option key={center.id} value={center.id}>{center.name}</option>)}
              </select>
              {form.formState.errors.distributionCenterId && (
                <span id="order-center-error" className="mt-1 block text-xs text-rose-600">{form.formState.errors.distributionCenterId.message}</span>
              )}
              {centers.isError && <span className="mt-1 block text-xs text-rose-600">{getApiErrorMessage(centers.error, 'El backend no permite consultar centros a este rol.')}</span>}
            </label>

            <div className="text-sm font-medium text-neutral-700 md:col-span-2">
              <label htmlFor={newStop ? 'new-stop-address' : 'order-stop'}>Parada</label>
              <div className="mt-2 flex gap-2" role="group" aria-label="Tipo de parada">
                <button type="button" aria-pressed={!newStop} onClick={() => { setNewStop(false); form.setValue('stopAddress', ''); form.setValue('stopZoneId', undefined); form.setValue('stopZoneName', '') }} className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs font-medium aria-pressed:bg-neutral-900 aria-pressed:text-white">Parada existente</button>
                <button type="button" aria-pressed={newStop} disabled={zones.isError} onClick={() => { setNewStop(true); form.setValue('stopId', undefined) }} className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs font-medium aria-pressed:bg-neutral-900 aria-pressed:text-white disabled:opacity-50">Nueva dirección</button>
              </div>
              {newStop ? (
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <label htmlFor="new-stop-address" className="text-xs font-medium text-neutral-600">Dirección
                    <input id="new-stop-address" aria-invalid={Boolean(form.formState.errors.stopId)} aria-describedby={form.formState.errors.stopId ? 'order-stop-error' : undefined} value={form.watch('stopAddress') ?? ''} onChange={(event) => form.setValue('stopAddress', event.target.value, { shouldValidate: true })} className="mt-1 block h-10 w-full rounded-lg border border-neutral-200 px-3 text-sm font-normal" />
                  </label>
                  <label htmlFor="new-stop-zone" className="text-xs font-medium text-neutral-600">Zona
                    <select id="new-stop-zone" aria-invalid={Boolean(form.formState.errors.stopId)} aria-describedby={form.formState.errors.stopId ? 'order-stop-error' : undefined} disabled={zones.isPending || zones.isError || !zones.data?.length} value={form.watch('stopZoneId') ?? ''} onChange={(event) => { const zoneId = Number(event.target.value) || undefined; form.setValue('stopZoneId', zoneId, { shouldValidate: true }); form.setValue('stopZoneName', zones.data?.find((zone) => zone.id === zoneId)?.name ?? '') }} className="mt-1 block h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm font-normal disabled:bg-neutral-50">
                      <option value="">{zones.isPending ? 'Cargando zonas…' : zones.isError ? 'Zonas no disponibles' : 'Selecciona una zona'}</option>
                      {(zones.data ?? []).map((zone) => <option key={zone.id} value={zone.id}>{zone.name}</option>)}
                    </select>
                  </label>
                </div>
              ) : (
                <StopSelector
                  id="order-stop"
                  ariaInvalid={Boolean(form.formState.errors.stopId)}
                  ariaDescribedBy={form.formState.errors.stopId ? 'order-stop-error' : undefined}
                  value={{ address: form.watch('stopAddress') ?? '', zoneId: form.watch('stopZoneId') ?? 0 }}
                  onChange={(selection, stop) => {
                    form.setValue('stopId', stop.id, { shouldValidate: true })
                    form.setValue('stopAddress', selection.address)
                    form.setValue('stopZoneId', selection.zoneId)
                    form.setValue('stopZoneName', stop.zoneName)
                  }}
                />
              )}
              {form.formState.errors.stopId && <p id="order-stop-error" className="mt-1 text-xs font-normal text-rose-600">{form.formState.errors.stopId.message}</p>}
              {newStop && zones.isError && <p role="alert" className="mt-1 text-xs font-normal text-rose-600">{getApiErrorMessage(zones.error, 'El backend no permite consultar zonas a este rol.')}</p>}
            </div>
          </div>

          {formError && (
            <p role="alert" className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {formError}
            </p>
          )}

          <PrimaryButton
            type="submit"
            fullWidth={false}
            loading={createOrder.isPending}
            disabled={centers.isPending || centers.isError || !centers.data?.length}
            className="mt-5"
          >
            {createOrder.isPending ? 'Guardando…' : 'Registrar pedido'}
          </PrimaryButton>
        </form>
      )}

      <section className="rounded-2xl border border-neutral-200 bg-white">
        <div className="flex flex-wrap gap-3 border-b border-neutral-200 p-4">
          <label className="relative min-w-[220px] flex-1">
            <span className="sr-only">Buscar pedidos</span>
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por descripción, zona o dirección"
              className="h-10 w-full rounded-lg border border-neutral-200 pl-9 pr-3 text-sm outline-none focus:border-neutral-500"
            />
          </label>

          <label className="flex items-center gap-2 text-sm text-neutral-600">
            <Filter className="h-4 w-4" />
            <span className="sr-only">Filtrar por zona</span>
            <select
              value={filters.zoneId ?? ''}
              onChange={(event) => updateFilter('zoneId', event.target.value ? Number(event.target.value) : undefined)}
              className="h-10 rounded-lg border border-neutral-200 bg-white px-3 outline-none focus:border-neutral-500"
            >
              <option value="">Todas las zonas</option>
              {(zones.data ?? []).map((zone) => (
                <option key={zone.id} value={zone.id}>
                  {zone.name}
                </option>
              ))}
            </select>
          </label>
          {zones.isError && <div className="flex items-center gap-2 text-sm text-rose-700" role="alert"><span>No se pudieron cargar las zonas.</span><button type="button" onClick={() => zones.refetch()} className="underline underline-offset-2">Reintentar</button></div>}

          <select
            aria-label="Filtrar por tipo de entrega"
            value={filters.deliveryType ?? ''}
            onChange={(event) => updateFilter('deliveryType', (event.target.value || undefined) as DeliveryType | undefined)}
            className="h-10 rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-neutral-500"
          >
            <option value="">Todos los tipos</option>
            {Object.entries(typeLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por prioridad"
            value={filters.priority ?? ''}
            onChange={(event) => updateFilter('priority', (event.target.value || undefined) as OrderPriority | undefined)}
            className="h-10 rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-neutral-500"
          >
            <option value="">Todas las prioridades</option>
            {Object.entries(priorityLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por estado"
            value={filters.status ?? ''}
            onChange={(event) => updateFilter('status', (event.target.value || undefined) as OrderStatus | undefined)}
            className="h-10 rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-neutral-500"
          >
            <option value="">Todos los estados</option>
            {Object.entries(statusLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {orders.isPending ? (
          <div className="p-8 text-center text-sm text-neutral-500">Cargando pedidos…</div>
        ) : orders.isError ? (
          <div className="p-8 text-center" role="alert">
            <p className="text-sm text-rose-600">No se pudieron cargar los pedidos.</p>
            <button type="button" onClick={() => orders.refetch()} className="mt-3 rounded-lg border border-neutral-200 px-3 py-1.5 text-sm font-medium hover:bg-neutral-50">Reintentar</button>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-8 text-center text-sm text-neutral-500">No hay pedidos que coincidan con los filtros.</div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
                  <tr>
                    <th className="px-4 py-3 font-medium" scope="col">Pedido</th>
                    <th className="px-4 py-3 font-medium" scope="col">Destino</th>
                    <th className="px-4 py-3 font-medium" scope="col">Tipo</th>
                    <th className="px-4 py-3 font-medium" scope="col">Prioridad</th>
                    <th className="px-4 py-3 font-medium" scope="col">Estado</th>
                    <th className="px-4 py-3 text-right font-medium" scope="col">Límite</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {filteredOrders.map((order: Order) => (
                    <tr key={order.id} className="list-enter hover:bg-neutral-50">
                      <td className="px-4 py-4">
                        <p className="font-medium text-neutral-900">#{order.id} · {order.description}</p>
                        <p className="mt-1 text-xs text-neutral-500">{order.weightKg} kg · {order.centerName}</p>
                      </td>
                      <td className="px-4 py-4">
                        <p className="text-neutral-700">{order.zoneName}</p>
                        <p className="mt-1 text-xs text-neutral-500">{order.address}</p>
                      </td>
                      <td className="px-4 py-4 text-neutral-600">{typeLabels[order.deliveryType]}</td>
                      <td className="px-4 py-4"><PriorityBadge priority={order.priority} /></td>
                      <td className="px-4 py-4 text-neutral-600">{statusLabels[order.status]}</td>
                      <td className="px-4 py-4 text-right text-neutral-600">
                        {new Date(order.deadlineAt).toLocaleString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between border-t border-neutral-200 px-4 py-3 text-sm text-neutral-600">
              <span>
                {orders.data?.totalCount ?? 0} pedidos · página {orders.data?.pageNumber ?? 1} de {totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setFilters((current) => ({ ...current, pageNumber: currentPage - 1 }))}
                  className="rounded-lg border border-neutral-200 px-3 py-1.5 disabled:opacity-40"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setFilters((current) => ({ ...current, pageNumber: currentPage + 1 }))}
                  className="rounded-lg border border-neutral-200 px-3 py-1.5 disabled:opacity-40"
                >
                  Siguiente
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
