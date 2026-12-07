import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Filter, MapPin, Pencil, Plus, X } from 'lucide-react'
import { stopsApi, type Stop, type StopPayload } from '../api/stops.api'
import { centersApi } from '../api/centers.api'
import { getApiErrorMessage } from '../api/http'
import { PrimaryButton } from '../components/ui/PrimaryButton'
import { TextField } from '../components/ui/TextField'
import { useToast } from '../components/ui/Toast'
import { stopSchema, type StopValues } from '../features/stops/schemas'

/** Pantalla de gestión de paradas: listado, filtro por zona y alta/edición. */
export function ParadasPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const notify = useToast()
  const zones = useQuery({ queryKey: ['zones'], queryFn: centersApi.listZones })
  const [zoneFilter, setZoneFilter] = useState<'all' | number>('all')
  const stops = useQuery({
    queryKey: ['stops', zoneFilter],
    queryFn: () => stopsApi.list(zoneFilter === 'all' ? undefined : zoneFilter),
  })
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Stop | null>(null)
  const [formError, setFormError] = useState('')

  const form = useForm<StopValues>({
    resolver: zodResolver(stopSchema),
    defaultValues: { address: '', zoneId: 0 },
  })

  const saveStop = useMutation({
    mutationFn: async (payload: StopPayload) =>
      editing ? stopsApi.update(editing.id, payload) : stopsApi.create(payload),
    onSuccess: async () => {
      notify(t('stops.saved'))
      await queryClient.invalidateQueries({ queryKey: ['stops'] })
      closeForm()
    },
    onError: (error) => setFormError(getApiErrorMessage(error, t('stops.saveError'))),
  })

  const filteredStops = useMemo(() => stops.data ?? [], [stops.data])

  function openCreate() {
    setEditing(null)
    form.reset({ address: '', zoneId: 0 })
    setFormError('')
    setFormOpen(true)
  }

  function openEdit(stop: Stop) {
    setEditing(stop)
    form.reset({ address: stop.address, zoneId: stop.zoneId })
    setFormError('')
    setFormOpen(true)
  }

  function closeForm() {
    setEditing(null)
    form.reset({ address: '', zoneId: 0 })
    setFormError('')
    setFormOpen(false)
  }

  function submit(values: StopValues) {
    setFormError('')
    saveStop.mutate({ address: values.address.trim(), zoneId: values.zoneId })
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-neutral-500">{t('stops.eyebrow')}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-neutral-900">{t('stops.title')}</h1>
          <p className="mt-1 text-sm text-neutral-500">{t('stops.subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={formOpen && !editing ? closeForm : openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-neutral-700"
        >
          {formOpen && !editing ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {formOpen && !editing ? t('stops.closeForm') : t('stops.new')}
        </button>
      </header>

      {formOpen && (
        <form onSubmit={form.handleSubmit(submit)} className="rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="mb-5 flex items-center gap-2">
            <MapPin className="h-5 w-5 text-neutral-500" />
            <h2 className="font-semibold text-neutral-900">
              {editing ? t('stops.editTitle', { id: editing.id }) : t('stops.createTitle')}
            </h2>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2"><TextField label={t('stops.fields.address')} error={form.formState.errors.address} placeholder={t('stops.fields.addressPlaceholder')} {...form.register('address')} /></div>
            <label className="text-sm font-medium text-neutral-700">
              {t('stops.fields.zone')}
              <select
                {...form.register('zoneId', { valueAsNumber: true })}
                disabled={zones.isPending || zones.isError || !zones.data?.length}
                aria-invalid={Boolean(form.formState.errors.zoneId)}
                aria-describedby={form.formState.errors.zoneId ? 'stop-zone-error' : undefined}
                className="mt-1.5 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3.5 font-normal outline-none focus:border-neutral-500 disabled:bg-neutral-50"
              >
                <option value="">{zones.isPending ? t('stops.fields.zoneLoading') : zones.isError ? t('stops.fields.zoneUnavailable') : t('stops.fields.zoneSelect')}</option>
                {(zones.data ?? []).map((zone) => (
                  <option key={zone.id} value={zone.id}>
                    {zone.name}
                  </option>
                ))}
              </select>
              {form.formState.errors.zoneId && (
                <span id="stop-zone-error" className="mt-1 block text-xs text-rose-600">{form.formState.errors.zoneId.message}</span>
              )}
              {zones.isError && <span className="mt-1 block text-xs text-rose-600">{getApiErrorMessage(zones.error, t('stops.fields.zonesForbidden'))}</span>}
            </label>
          </div>
          {formError && (
            <p role="alert" className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {formError}
            </p>
          )}
          <div className="mt-5 flex gap-3">
            <PrimaryButton
              type="submit"
              fullWidth={false}
              loading={saveStop.isPending}
              disabled={zones.isPending || zones.isError || !zones.data?.length}
            >
              {saveStop.isPending ? t('stops.saving') : editing ? t('stops.saveChanges') : t('stops.createTitle')}
            </PrimaryButton>
            {editing && (
              <button
                type="button"
                onClick={closeForm}
                className="rounded-lg border border-neutral-200 px-4 py-2.5 text-sm font-semibold text-neutral-700 hover:bg-neutral-50"
              >
                {t('stops.cancel')}
              </button>
            )}
          </div>
        </form>
      )}

      <section className="rounded-2xl border border-neutral-200 bg-white">
        <div className="flex flex-wrap gap-3 border-b border-neutral-200 p-4">
          <label className="flex items-center gap-2 text-sm text-neutral-600">
            <Filter className="h-4 w-4" />
            <span className="sr-only">{t('stops.filterZone')}</span>
            <select
              value={zoneFilter}
              onChange={(event) =>
                setZoneFilter(event.target.value === 'all' ? 'all' : Number(event.target.value))
              }
              className="h-10 rounded-lg border border-neutral-200 bg-white px-3 outline-none focus:border-neutral-500"
            >
              <option value="all">{t('stops.allZones')}</option>
              {(zones.data ?? []).map((zone) => (
                <option key={zone.id} value={zone.id}>
                  {zone.name}
                </option>
              ))}
            </select>
          </label>
          {zones.isError && <div className="flex items-center gap-2 text-sm text-rose-700" role="alert">
            <span>{t('stops.zonesError')}</span>
            <button type="button" onClick={() => zones.refetch()} className="underline underline-offset-2">{t('stops.retry')}</button>
          </div>}
        </div>

        {stops.isPending ? (
          <div className="p-8 text-center text-sm text-neutral-500">{t('stops.loading')}</div>
        ) : stops.isError ? (
          <div className="p-8 text-center">
            <p className="text-sm text-rose-600">{t('stops.error')}</p>
            <button type="button" onClick={() => stops.refetch()} className="mt-3 rounded-lg border border-neutral-200 px-3 py-1.5 text-sm font-medium hover:bg-neutral-50">{t('stops.retry')}</button>
          </div>
        ) : filteredStops.length === 0 ? (
          <div className="p-8 text-center text-sm text-neutral-500">
            {t('stops.empty')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
                <tr>
                  <th className="px-4 py-3 font-medium" scope="col">{t('stops.columns.stop')}</th>
                  <th className="px-4 py-3 font-medium" scope="col">{t('stops.columns.zone')}</th>
                  <th className="px-4 py-3 font-medium" scope="col">{t('stops.columns.address')}</th>
                  <th className="px-4 py-3 text-right font-medium" scope="col">{t('stops.columns.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {filteredStops.map((stop) => (
                  <tr key={stop.id} className="list-enter hover:bg-neutral-50">
                    <td className="px-4 py-4 font-medium text-neutral-900">#{stop.id}</td>
                    <td className="px-4 py-4 text-neutral-700">{stop.zoneName}</td>
                    <td className="px-4 py-4 text-neutral-600">{stop.address}</td>
                    <td className="px-4 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => openEdit(stop)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                      >
                        <Pencil className="h-3.5 w-3.5" /> {t('stops.edit')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
