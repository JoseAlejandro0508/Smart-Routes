// Clasificación de un pedido pendiente: prioridad, tipo de entrega y parada.
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Package, X } from 'lucide-react'
import { centersApi } from '../../api/centers.api'
import { getApiErrorMessage } from '../../api/http'
import { ordersApi, type ClassifyOrderPayload, type DeliveryType, type OrderPriority } from '../../api/orders.api'
import { PrimaryButton } from '../../components/ui/PrimaryButton'
import { useToast } from '../../components/ui/Toast'
import { PRIORITY_KEYS, TYPE_KEYS } from './orderLabels'

export function OrderClassifyPanel({ orderId, onClose }: { orderId: number; onClose: () => void }) {
  const { t } = useTranslation()
  const notify = useToast()
  const queryClient = useQueryClient()
  const [classifyError, setClassifyError] = useState('')
  const [classifyPayload, setClassifyPayload] = useState<ClassifyOrderPayload>({})

  const zones = useQuery({ queryKey: ['zones'], queryFn: centersApi.listZones })

  const classifyOrder = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: ClassifyOrderPayload }) =>
      ordersApi.classify(id, payload),
    onSuccess: async () => {
      notify(t('orders.classified'))
      setClassifyPayload({})
      setClassifyError('')
      await queryClient.invalidateQueries({ queryKey: ['orders'] })
      onClose()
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

  return (
    <div className="rounded-2xl border border-neutral-200 bg-white p-5 mt-4">
      <div className="mb-4 flex items-center gap-2">
        <Package className="h-5 w-5 text-neutral-500" />
        <h2 className="font-semibold text-neutral-900">{t('orders.classifyTitle', { id: orderId })}</h2>
        <button
          type="button"
          onClick={onClose}
          className="ml-auto rounded-lg hover:bg-neutral-100 text-neutral-500 hover:text-neutral-900 transition-colors"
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
          classifyOrder.mutate({ id: orderId, payload: classifyPayload })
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
            onClick={onClose}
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
  )
}
