// Formulario de alta de pedidos: valida con zod, crea el pedido y refresca el listado.
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Package } from 'lucide-react'
import { centersApi } from '../../api/centers.api'
import { getApiErrorMessage } from '../../api/http'
import { ordersApi, type CreateOrderPayload, type DeliveryType, type OrderPriority } from '../../api/orders.api'
import { StopSelector } from '../../components/ui/StopSelector'
import { PrimaryButton } from '../../components/ui/PrimaryButton'
import { TextField } from '../../components/ui/TextField'
import { useToast } from '../../components/ui/Toast'
import { useAuth } from '../auth/AuthProvider'
import { orderSchema, type OrderValues } from './schemas'
import { PRIORITY_KEYS, TYPE_KEYS } from './orderLabels'

function emptyOrderValues(): OrderValues {
  return {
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
  }
}

export function OrderCreateForm({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const notify = useToast()
  const queryClient = useQueryClient()
  const [formError, setFormError] = useState('')
  const [newStop, setNewStop] = useState(false)

  const centers = useQuery({
    queryKey: ['my-centers'],
    queryFn: centersApi.listMine,
    enabled: user?.role === 'LogisticsCoordinator',
  })
  const zones = useQuery({ queryKey: ['zones'], queryFn: centersApi.listZones })

  const form = useForm<OrderValues>({
    resolver: zodResolver(orderSchema),
    defaultValues: emptyOrderValues(),
  })

  const createOrder = useMutation({
    mutationFn: (payload: CreateOrderPayload) => ordersApi.create(payload),
    onSuccess: async () => {
      notify(t('orders.created'))
      await queryClient.invalidateQueries({ queryKey: ['orders'] })
      form.reset(emptyOrderValues())
      setFormError('')
      onClose()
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

  return (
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
  )
}
