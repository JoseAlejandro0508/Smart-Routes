import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Filter, Package, Plus, Search, X } from 'lucide-react'
import { centersApi } from '../api/centers.api'
import { getApiErrorMessage } from '../api/http'
import {
  ordersApi,
  type ClassifyOrderPayload,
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

const TYPE_KEYS: Record<DeliveryType, string> = {
  Parcel: 'orders.types.Parcel',
  Documents: 'orders.types.Documents',
  Perishable: 'orders.types.Perishable',
}
const PRIORITY_KEYS: Record<OrderPriority, string> = {
  Low: 'orders.priorities.Low',
  Medium: 'orders.priorities.Medium',
  Urgent: 'orders.priorities.Urgent',
}
const STATUS_KEYS: Record<OrderStatus, string> = {
  Pending: 'orders.statuses.Pending',
  InRoute: 'orders.statuses.InRoute',
  Delivered: 'orders.statuses.Delivered',
  Returned: 'orders.statuses.Returned',
}

function PriorityBadge({ priority }: { priority: OrderPriority }) {
  const { t } = useTranslation()
  const tone =
    priority === 'Urgent'
      ? 'bg-rose-50 text-rose-700'
      : priority === 'Medium'
        ? 'bg-amber-50 text-amber-700'
        : 'bg-neutral-100 text-neutral-600'
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${tone}`}>{t(PRIORITY_KEYS[priority])}</span>
}

/** Pantalla del banco de pedidos: listado, filtros, paginación y alta de pedidos. */
export function PedidosPage() {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? 'es'
  const { user } = useAuth()
  const notify = useToast()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<ListOrdersParams>({ pageNumber: 1, pageSize: 20 })
  const [formOpen, setFormOpen] = useState(false)
  const [formError, setFormError] = useState('')
  const [newStop, setNewStop] = useState(false)
  const [classifyingOrderId, setClassifyingOrderId] = useState<number | null>(null)
  const [classifyError, setClassifyError] = useState('')
  const [classifyPayload, setClassifyPayload] = useState<ClassifyOrderPayload>({})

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
      notify(t('orders.created'))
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
        setFormError(t('orders.duplicate'))
        return
      }
      setFormError(getApiErrorMessage(error, t('orders.createError')))
    },
  })

  const classifyOrder = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: ClassifyOrderPayload }) =>
      ordersApi.classify(id, payload),
    onSuccess: async () => {
      notify(t('orders.classified'))
      setClassifyingOrderId(null)
      setClassifyPayload({})
      setClassifyError('')
      await queryClient.invalidateQueries({ queryKey: ['orders'] })
    },
    onError: (error) => {
      const status = (error as { response?: { status?: number } } | undefined)?.response?.status
      if (status === 403) {
        setClassifyError(t('orders.classifyForbidden'))
      } else if (status === 409) {
        setClassifyError(t('orders.classifyConflict'))
      } else if (status === 404) {
        setClassifyError(t('orders.classifyNotFound'))
      } else {
        setClassifyError(getApiErrorMessage(error, t('orders.classifyError')))
      }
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

      {formOpen && (
        <form onSubmit={form.handleSubmit(submitOrder)} className="rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="mb-5 flex items-center gap-2">
            <Package className="h-5 w-5 text-neutral-500" />
            <h2 className="font-semibold text-neutral-900">{t('orders.createTitle')}</h2>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2"><TextField label={t('orders.fields.description')} error={form.formState.errors.description} placeholder={t('orders.fields.descriptionPlaceholder')} {...form.register('description')} /></div>

            <label className="text-sm font-medium text-neutral-700">
              {t('orders.fields.deliveryType')}
              <select
                {...form.register('deliveryType')}
                className="mt-1.5 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3.5 font-normal outline-none focus:border-neutral-500"
              >
                {Object.keys(TYPE_KEYS).map((value) => (
                  <option key={value} value={value}>
                    {t(TYPE_KEYS[value as DeliveryType])}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm font-medium text-neutral-700">
              {t('orders.fields.priority')}
              <select
                {...form.register('priority')}
                className="mt-1.5 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3.5 font-normal outline-none focus:border-neutral-500"
              >
                {Object.keys(PRIORITY_KEYS).map((value) => (
                  <option key={value} value={value}>
                    {t(PRIORITY_KEYS[value as OrderPriority])}
                  </option>
                ))}
              </select>
            </label>

            <TextField label={t('orders.fields.weight')} type="number" min="0.1" step="0.1" error={form.formState.errors.weightKg} {...form.register('weightKg', { valueAsNumber: true })} />

            <TextField label={t('orders.fields.entryDate')} type="date" error={form.formState.errors.entryDate} {...form.register('entryDate')} />

            <TextField label={t('orders.fields.deadline')} type="datetime-local" error={form.formState.errors.deadlineAt} {...form.register('deadlineAt')} />

            <label className="text-sm font-medium text-neutral-700">
              {t('orders.fields.center')}
              <select
                {...form.register('distributionCenterId', { valueAsNumber: true })}
                disabled={centers.isPending || centers.isError || !centers.data?.length}
                aria-invalid={Boolean(form.formState.errors.distributionCenterId)}
                aria-describedby={form.formState.errors.distributionCenterId ? 'order-center-error' : undefined}
                className="mt-1.5 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3.5 font-normal outline-none focus:border-neutral-500 disabled:bg-neutral-50"
              >
                <option value="">{centers.isPending ? t('orders.fields.centerLoading') : centers.isError ? t('orders.fields.centerUnavailable') : t('orders.fields.centerSelect')}</option>
                {(centers.data ?? []).map((center) => <option key={center.id} value={center.id}>{center.name}</option>)}
              </select>
              {form.formState.errors.distributionCenterId && (
                <span id="order-center-error" className="mt-1 block text-xs text-rose-600">{form.formState.errors.distributionCenterId.message}</span>
              )}
              {centers.isError && <span className="mt-1 block text-xs text-rose-600">{getApiErrorMessage(centers.error, t('orders.fields.centerForbidden'))}</span>}
            </label>

            <div className="text-sm font-medium text-neutral-700 md:col-span-2">
              <label htmlFor={newStop ? 'new-stop-address' : 'order-stop'}>{t('orders.fields.stop')}</label>
              <div className="mt-2 flex gap-2" role="group" aria-label={t('orders.stopType')}>
                <button type="button" aria-pressed={!newStop} onClick={() => { setNewStop(false); form.setValue('stopAddress', ''); form.setValue('stopZoneId', undefined); form.setValue('stopZoneName', '') }} className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs font-medium aria-pressed:bg-neutral-900 aria-pressed:text-white">{t('orders.fields.existingStop')}</button>
                <button type="button" aria-pressed={newStop} disabled={zones.isError} onClick={() => { setNewStop(true); form.setValue('stopId', undefined) }} className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs font-medium aria-pressed:bg-neutral-900 aria-pressed:text-white disabled:opacity-50">{t('orders.fields.newAddress')}</button>
              </div>
              {newStop ? (
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <label htmlFor="new-stop-address" className="text-xs font-medium text-neutral-600">{t('orders.fields.address')}
                    <input id="new-stop-address" aria-invalid={Boolean(form.formState.errors.stopId)} aria-describedby={form.formState.errors.stopId ? 'order-stop-error' : undefined} value={form.watch('stopAddress') ?? ''} onChange={(event) => form.setValue('stopAddress', event.target.value, { shouldValidate: true })} className="mt-1 block h-10 w-full rounded-lg border border-neutral-200 px-3 text-sm font-normal" />
                  </label>
                  <label htmlFor="new-stop-zone" className="text-xs font-medium text-neutral-600">{t('orders.fields.zone')}
                    <select id="new-stop-zone" aria-invalid={Boolean(form.formState.errors.stopId)} aria-describedby={form.formState.errors.stopId ? 'order-stop-error' : undefined} disabled={zones.isPending || zones.isError || !zones.data?.length} value={form.watch('stopZoneId') ?? ''} onChange={(event) => { const zoneId = Number(event.target.value) || undefined; form.setValue('stopZoneId', zoneId, { shouldValidate: true }); form.setValue('stopZoneName', zones.data?.find((zone) => zone.id === zoneId)?.name ?? '') }} className="mt-1 block h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm font-normal disabled:bg-neutral-50">
                      <option value="">{zones.isPending ? t('orders.fields.zoneLoading') : zones.isError ? t('orders.fields.zoneUnavailable') : t('orders.fields.zoneSelect')}</option>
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
              {newStop && zones.isError && <p role="alert" className="mt-1 text-xs font-normal text-rose-600">{getApiErrorMessage(zones.error, t('orders.fields.zonesForbidden'))}</p>}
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
            {createOrder.isPending ? t('orders.saving') : t('orders.createTitle')}
          </PrimaryButton>
        </form>
      )}

      <section className="rounded-2xl border border-neutral-200 bg-white">
        <div className="flex flex-wrap gap-3 border-b border-neutral-200 p-4">
          <label className="relative min-w-[220px] flex-1">
            <span className="sr-only">{t('orders.search')}</span>
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('orders.searchPlaceholder')}
              className="h-10 w-full rounded-lg border border-neutral-200 pl-9 pr-3 text-sm outline-none focus:border-neutral-500"
            />
          </label>

          <label className="flex items-center gap-2 text-sm text-neutral-600">
            <Filter className="h-4 w-4" />
            <span className="sr-only">{t('orders.filterZone')}</span>
            <select
              value={filters.zoneId ?? ''}
              onChange={(event) => updateFilter('zoneId', event.target.value ? Number(event.target.value) : undefined)}
              className="h-10 rounded-lg border border-neutral-200 bg-white px-3 outline-none focus:border-neutral-500"
            >
              <option value="">{t('orders.allZones')}</option>
              {(zones.data ?? []).map((zone) => (
                <option key={zone.id} value={zone.id}>
                  {zone.name}
                </option>
              ))}
            </select>
          </label>
          {zones.isError && <div className="flex items-center gap-2 text-sm text-rose-700" role="alert"><span>{t('orders.zonesError')}</span><button type="button" onClick={() => zones.refetch()} className="underline underline-offset-2">{t('orders.retry')}</button></div>}

          <select
            aria-label={t('orders.filterType')}
            value={filters.deliveryType ?? ''}
            onChange={(event) => updateFilter('deliveryType', (event.target.value || undefined) as DeliveryType | undefined)}
            className="h-10 rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-neutral-500"
          >
            <option value="">{t('orders.allTypes')}</option>
            {Object.keys(TYPE_KEYS).map((value) => (
              <option key={value} value={value}>
                {t(TYPE_KEYS[value as DeliveryType])}
              </option>
            ))}
          </select>

          <select
            aria-label={t('orders.filterPriority')}
            value={filters.priority ?? ''}
            onChange={(event) => updateFilter('priority', (event.target.value || undefined) as OrderPriority | undefined)}
            className="h-10 rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-neutral-500"
          >
            <option value="">{t('orders.allPriorities')}</option>
            {Object.keys(PRIORITY_KEYS).map((value) => (
              <option key={value} value={value}>
                {t(PRIORITY_KEYS[value as OrderPriority])}
              </option>
            ))}
          </select>

          <select
            aria-label={t('orders.filterStatus')}
            value={filters.status ?? ''}
            onChange={(event) => updateFilter('status', (event.target.value || undefined) as OrderStatus | undefined)}
            className="h-10 rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-neutral-500"
          >
            <option value="">{t('orders.allStatuses')}</option>
            {Object.keys(STATUS_KEYS).map((value) => (
              <option key={value} value={value}>
                {t(STATUS_KEYS[value as OrderStatus])}
              </option>
            ))}
          </select>
        </div>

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
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
                  <tr>
                    <th className="px-4 py-3 font-medium" scope="col">{t('orders.columns.order')}</th>
                    <th className="px-4 py-3 font-medium" scope="col">{t('orders.columns.destination')}</th>
                    <th className="px-4 py-3 font-medium" scope="col">{t('orders.columns.type')}</th>
                    <th className="px-4 py-3 font-medium" scope="col">{t('orders.columns.priority')}</th>
                    <th className="px-4 py-3 font-medium" scope="col">{t('orders.columns.status')}</th>
                    <th className="px-4 py-3 text-right font-medium" scope="col">{t('orders.columns.deadline')}</th>
                    <th className="px-4 py-3 font-medium text-right" scope="col">{t('orders.columns.actions')}</th>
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
                      <td className="px-4 py-4 text-neutral-600">{t(TYPE_KEYS[order.deliveryType])}</td>
                      <td className="px-4 py-4"><PriorityBadge priority={order.priority} /></td>
                      <td className="px-4 py-4 text-neutral-600">{t(STATUS_KEYS[order.status])}</td>
                      <td className="px-4 py-4 text-right text-neutral-600">
                        {new Date(order.deadlineAt).toLocaleString(locale, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="px-4 py-4 text-right">
                        {order.status === 'Pending' && user?.role === 'LogisticsCoordinator' && (
                          <button
                            type="button"
                            onClick={() => {
                              setClassifyingOrderId(order.id)
                              setClassifyPayload({})
                              setClassifyError('')
                            }}
                            disabled={classifyingOrderId === order.id && classifyOrder.isPending}
                            className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-50"
                          >
                            {classifyingOrderId === order.id && classifyOrder.isPending
                              ? t('orders.classifying')
                              : t('orders.classify')}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {classifyingOrderId !== null && (
              <div className="rounded-2xl border border-neutral-200 bg-white p-5 mt-4">
                <div className="mb-4 flex items-center gap-2">
                  <Package className="h-5 w-5 text-neutral-500" />
                  <h2 className="font-semibold text-neutral-900">{t('orders.classifyTitle', { id: classifyingOrderId })}</h2>
                  <button
                    type="button"
                    onClick={() => { setClassifyingOrderId(null); setClassifyError(''); setClassifyPayload({}) }}
                    className="ml-auto rounded-lg hover:bg-neutral-100 text-neutral-400 hover:text-neutral-900 transition-colors"
                    aria-label={t('orders.close')}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {classifyError && (
                  <p role="alert" className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
                    {classifyError}
                  </p>
                )}

                <form
                  onSubmit={(event) => {
                    event.preventDefault()
                    setClassifyError('')
                    classifyOrder.mutate({ id: classifyingOrderId!, payload: classifyPayload })
                  }}
                  className="grid gap-3 md:grid-cols-2"
                >
                  <label className="text-sm font-medium text-neutral-700">
                    {t('orders.fields.priority')}
                    <select
                      value={classifyPayload.priority ?? ''}
                      onChange={(event) => setClassifyPayload((p) => ({ ...p, priority: (event.target.value || undefined) as OrderPriority | undefined }))}
                      className="mt-1.5 h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 font-normal outline-none focus:border-neutral-500"
                    >
                      <option value="">{t('orders.fields.priorityKeep')}</option>
                      {Object.entries(PRIORITY_KEYS).map(([value, key]) => (
                        <option key={value} value={value}>
                          {t(key)}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="text-sm font-medium text-neutral-700">
                    {t('orders.fields.deliveryType')}
                    <select
                      value={classifyPayload.deliveryType ?? ''}
                      onChange={(event) => setClassifyPayload((p) => ({ ...p, deliveryType: (event.target.value || undefined) as DeliveryType | undefined }))}
                      className="mt-1.5 h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 font-normal outline-none focus:border-neutral-500"
                    >
                      <option value="">{t('orders.fields.deliveryTypeKeep')}</option>
                      {Object.entries(TYPE_KEYS).map(([value, key]) => (
                        <option key={value} value={value}>
                          {t(key)}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="md:col-span-2">
                    <label className="text-sm font-medium text-neutral-700 block mb-1">{t('orders.fields.stop')}</label>
                    <div className="flex gap-2" role="group" aria-label={t('orders.stopType')}>
                      <button
                        type="button"
                        aria-pressed={!classifyPayload.stopId && !classifyPayload.stop}
                        onClick={() => setClassifyPayload((p) => ({ ...p, stopId: undefined, stop: undefined }))}
                        className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs font-medium"
                      >
                        {t('orders.fields.existingStop')}
                      </button>
                      <button
                        type="button"
                        aria-pressed={Boolean(classifyPayload.stopId || classifyPayload.stop)}
                        onClick={() => setClassifyPayload((p) => ({ ...p, stopId: undefined, stop: undefined }))}
                        disabled={zones.isError || !zones.data?.length}
                        className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs font-medium disabled:opacity-50"
                      >
                        {t('orders.fields.newAddress')}
                      </button>
                    </div>
                    {classifyPayload.stopId === undefined && !classifyPayload.stop && zones.data?.length && (
                      <div className="mt-2">
                        <label className="text-xs font-medium text-neutral-600 block mb-1">{t('orders.fields.stopSelect')}</label>
                        <select
                          value={classifyPayload.stopId ?? ''}
                          onChange={(event) => {
                            const stopId = Number(event.target.value) || undefined
                            setClassifyPayload((p) => ({ ...p, stopId, stop: undefined }))
                          }}
                          className="h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-neutral-500"
                        >
                          <option value="">{t('orders.fields.stopSelectPlaceholder')}</option>
                          {zones.data.map((zone) => (
                            <option key={zone.id} value={zone.id}>
                              {zone.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    {classifyPayload.stop && (
                      <div className="mt-2 grid gap-3 sm:grid-cols-2">
                        <label className="text-xs font-medium text-neutral-600 block">{t('orders.fields.address')}</label>
                        <input
                          value={classifyPayload.stop.address ?? ''}
                          onChange={(event) => setClassifyPayload((p) => ({ ...p, stop: { ...p.stop!, address: event.target.value } }))}
                          className="mt-1 block h-10 w-full rounded-lg border border-neutral-200 px-3 text-sm font-normal"
                        />
                        <label className="text-xs font-medium text-neutral-600 block">{t('orders.fields.zone')}</label>
                        <select
                          value={String(classifyPayload.stop?.zoneId ?? '')}
                          onChange={(event) => {
                            const zoneId = Number(event.target.value)
                            if (Number.isFinite(zoneId)) {
                              setClassifyPayload((p) => ({ ...p, stop: { ...p.stop!, zoneId } }))
                            }
                          }}
                          className="mt-1 block h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm font-normal disabled:bg-neutral-50"
                          disabled={zones.isError || !zones.data?.length}
                        >
                          <option value="">{t('orders.fields.zoneSelect')}</option>
                          {(zones.data ?? []).map((zone) => (
                            <option key={zone.id} value={zone.id}>{zone.name}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="md:col-span-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => { setClassifyingOrderId(null); setClassifyError(''); setClassifyPayload({}) }}
                      className="flex-1 rounded-lg border border-neutral-300 px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
                    >
                      {t('orders.cancel')}
                    </button>
                    <PrimaryButton
                      type="submit"
                      fullWidth={false}
                      loading={classifyOrder.isPending}
                      disabled={classifyOrder.isPending}
                    >
                      {t('orders.classify')}
                    </PrimaryButton>
                  </div>
                </form>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 px-4 py-3 text-sm text-neutral-600">
              <span>
                {t('orders.summary', { count: orders.data?.totalCount ?? 0, page: orders.data?.pageNumber ?? 1, total: totalPages })}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setFilters((current) => ({ ...current, pageNumber: currentPage - 1 }))}
                  className="rounded-lg border border-neutral-200 px-3 py-1.5 disabled:opacity-40"
                >
                  {t('orders.previous')}
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setFilters((current) => ({ ...current, pageNumber: currentPage + 1 }))}
                  className="rounded-lg border border-neutral-200 px-3 py-1.5 disabled:opacity-40"
                >
                  {t('orders.next')}
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
