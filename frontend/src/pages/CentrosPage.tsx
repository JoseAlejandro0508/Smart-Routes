// src/pages/CentrosPage.tsx
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Building2, MapPinned, Pencil, Plus, Save, Trash2, X } from 'lucide-react'
import { centersApi, type CenterPayload, type DistributionCenter, type Zone } from '../api/centers.api'
import { getApiErrorMessage } from '../api/http'
import { PrimaryButton } from '../components/ui/PrimaryButton'
import { TextField } from '../components/ui/TextField'
import { useToast } from '../components/ui/Toast'
import { QueryErrorState } from '../components/ui/QueryErrorState'
import { centerSchema, zoneSchema, type CenterValues, type ZoneValues } from '../features/centers/schemas'

const emptyCenter: CenterValues = {
  name: '',
  logisticsProgram: '',
  latitude: undefined,
  longitude: undefined,
  coveredZoneIds: [],
}

/** Pantalla administrativa de centros de distribución, zonas y cobertura. */
export function CentrosPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const notify = useToast()
  const [centerFormOpen, setCenterFormOpen] = useState(false)
  const [editingCenter, setEditingCenter] = useState<DistributionCenter | null>(null)
  const [editingZone, setEditingZone] = useState<Zone | null>(null)
  const [actionError, setActionError] = useState('')

  const centers = useQuery({ queryKey: ['centers'], queryFn: centersApi.list })
  const zones = useQuery({ queryKey: ['zones'], queryFn: centersApi.listZones })

  const centerForm = useForm<CenterValues>({
    resolver: zodResolver(centerSchema),
    defaultValues: emptyCenter,
  })
  const zoneForm = useForm<ZoneValues>({
    resolver: zodResolver(zoneSchema),
    defaultValues: { name: '' },
  })

  const saveCenter = useMutation({
    mutationFn: async (values: CenterValues) => {
      const payload: CenterPayload = {
        name: values.name,
        logisticsProgram: values.logisticsProgram,
        latitude: values.latitude,
        longitude: values.longitude,
        coveredZoneIds: values.coveredZoneIds,
      }
      if (editingCenter) {
        await centersApi.update(editingCenter.id, payload)
      } else {
        // The create endpoint ignores the zones: create first and then associate them (CTR-06).
        const centerId = await centersApi.create(payload)
        if (values.coveredZoneIds.length > 0) {
          await centersApi.addCoveredZones(centerId, values.coveredZoneIds)
        }
      }
    },
    onSuccess: async () => {
      notify(t('centers.saved'))
      await queryClient.invalidateQueries({ queryKey: ['centers'] })
      closeCenterForm()
    },
    onError: (error) => setActionError(getApiErrorMessage(error, t('centers.saveError'))),
  })

  const deleteCenter = useMutation({
    mutationFn: centersApi.remove,
    onSuccess: async () => {
      notify(t('centers.deleted'))
      await queryClient.invalidateQueries({ queryKey: ['centers'] })
    },
    onError: (error) => setActionError(getApiErrorMessage(error, t('centers.deleteError'))),
  })

  const saveZone = useMutation({
    mutationFn: async (values: ZoneValues) => {
      if (editingZone) {
        await centersApi.updateZone(editingZone.id, values)
      } else {
        await centersApi.createZone(values)
      }
    },
    onSuccess: async () => {
      notify(t('centers.zoneSaved'))
      await queryClient.invalidateQueries({ queryKey: ['zones'] })
      setEditingZone(null)
      zoneForm.reset({ name: '' })
    },
    onError: (error) => setActionError(getApiErrorMessage(error, t('centers.zoneSaveError'))),
  })

  const deleteZone = useMutation({
    mutationFn: centersApi.removeZone,
    onSuccess: async () => {
      notify(t('centers.zoneDeleted'))
      await queryClient.invalidateQueries({ queryKey: ['zones'] })
    },
    onError: (error) => setActionError(getApiErrorMessage(error, t('centers.zoneDeleteError'))),
  })

  const selectedZoneIds = centerForm.watch('coveredZoneIds')

  function openCreateCenter() {
    setEditingCenter(null)
    setActionError('')
    centerForm.reset(emptyCenter)
    setCenterFormOpen(true)
  }

  function openEditCenter(center: DistributionCenter) {
    setEditingCenter(center)
    setActionError('')
    centerForm.reset({
      name: center.name,
      logisticsProgram: center.logisticsProgram,
      latitude: center.latitude ?? undefined,
      longitude: center.longitude ?? undefined,
      coveredZoneIds: center.coveredZoneIds,
    })
    setCenterFormOpen(true)
  }

  function closeCenterForm() {
    setEditingCenter(null)
    setCenterFormOpen(false)
    setActionError('')
    centerForm.reset(emptyCenter)
  }

  function toggleZone(zoneId: number) {
    const next = selectedZoneIds.includes(zoneId)
      ? selectedZoneIds.filter((id) => id !== zoneId)
      : [...selectedZoneIds, zoneId]
    centerForm.setValue('coveredZoneIds', next, { shouldValidate: true })
  }

  function startEditZone(zone: Zone) {
    setEditingZone(zone)
    setActionError('')
    zoneForm.reset({ name: zone.name })
  }

  function zoneName(zoneId: number) {
    return zones.data?.find((zone) => zone.id === zoneId)?.name ?? t('centers.zonePrefix', { id: zoneId })
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-neutral-500">{t('centers.eyebrow')}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-neutral-900">{t('centers.title')}</h1>
          <p className="mt-1 text-sm text-neutral-500">{t('centers.subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={centerFormOpen ? closeCenterForm : openCreateCenter}
          className="inline-flex items-center gap-2 rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-neutral-700"
        >
          {centerFormOpen ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {centerFormOpen ? t('centers.closeForm') : t('centers.new')}
        </button>
      </header>

      {actionError && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {actionError}
        </p>
      )}

      {centerFormOpen && (
        <form
          onSubmit={centerForm.handleSubmit((values) => saveCenter.mutate(values))}
          className="rounded-2xl border border-neutral-200 bg-white p-5"
        >
          <div className="mb-5 flex items-center gap-2">
            <Building2 className="h-5 w-5 text-neutral-500" />
            <h2 className="font-semibold text-neutral-900">
              {editingCenter ? t('centers.edit', { name: editingCenter.name }) : t('centers.createTitle')}
            </h2>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <TextField label={t('centers.fields.name')} error={centerForm.formState.errors.name} placeholder={t('centers.fields.namePlaceholder')} {...centerForm.register('name')} />

            <TextField label={t('centers.fields.logisticsProgram')} error={centerForm.formState.errors.logisticsProgram} placeholder={t('centers.fields.programPlaceholder')} {...centerForm.register('logisticsProgram')} />

            <TextField label={t('centers.fields.latitude')} type="number" step="any" error={centerForm.formState.errors.latitude} placeholder="23.132" {...centerForm.register('latitude', { setValueAs: (value) => (value === '' || value === null ? undefined : Number(value)) })} />

            <TextField label={t('centers.fields.longitude')} type="number" step="any" error={centerForm.formState.errors.longitude} placeholder="-82.374" {...centerForm.register('longitude', { setValueAs: (value) => (value === '' || value === null ? undefined : Number(value)) })} />
          </div>

          <fieldset className="mt-5">
            <legend className="text-sm font-medium text-neutral-700">{t('centers.fields.zones')}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {(zones.data ?? []).map((zone) => (
                <label
                  key={zone.id}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${
                    selectedZoneIds.includes(zone.id)
                      ? 'border-neutral-900 bg-neutral-900 text-white'
                      : 'border-neutral-200 bg-white text-neutral-700'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    checked={selectedZoneIds.includes(zone.id)}
                    onChange={() => toggleZone(zone.id)}
                    aria-invalid={Boolean(centerForm.formState.errors.coveredZoneIds)}
                    aria-describedby={centerForm.formState.errors.coveredZoneIds ? 'center-zones-error' : undefined}
                  />
                  {zone.name}
                </label>
              ))}
            </div>
            {centerForm.formState.errors.coveredZoneIds && (
              <p id="center-zones-error" className="mt-1 text-xs text-rose-600">{centerForm.formState.errors.coveredZoneIds.message}</p>
            )}
          </fieldset>

          <div className="mt-5 flex gap-3">
            <PrimaryButton type="submit" fullWidth={false} loading={saveCenter.isPending}>
              <Save className="h-4 w-4" />
              {saveCenter.isPending ? t('centers.saving') : editingCenter ? t('centers.save') : t('centers.register')}
            </PrimaryButton>
            <button
              type="button"
              onClick={closeCenterForm}
              className="rounded-lg border border-neutral-200 px-4 py-2.5 text-sm font-semibold text-neutral-700 hover:bg-neutral-50"
            >
              {t('centers.cancel')}
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(320px,0.6fr)]">
        <section className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
          <div className="flex items-center gap-2 border-b border-neutral-200 px-5 py-4">
            <Building2 className="h-5 w-5 text-neutral-500" />
            <h2 className="font-semibold text-neutral-900">{t('centers.centersTitle')}</h2>
          </div>

          {centers.isPending ? (
            <p className="p-8 text-center text-sm text-neutral-500">{t('centers.loading')}</p>
          ) : centers.isError ? (
            <QueryErrorState message={t('centers.error')} onRetry={() => centers.refetch()} />
          ) : (centers.data ?? []).length === 0 ? (
            <p className="p-8 text-center text-sm text-neutral-500">{t('centers.empty')}</p>
          ) : (
            <div className="divide-y divide-neutral-100">
              {(centers.data ?? []).map((center) => (
                <article key={center.id} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-neutral-900">{center.name}</h3>
                      <p className="mt-1 text-sm text-neutral-500">{center.logisticsProgram}</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => openEditCenter(center)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                      >
                        <Pencil className="h-3.5 w-3.5" /> {t('centers.editAction')}
                      </button>
                      <button
                        type="button"
                        disabled={deleteCenter.isPending}
                        onClick={() => deleteCenter.mutate(center.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> {t('centers.deleteAction')}
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                    <MapPinned className="h-3.5 w-3.5" />
                    {center.latitude != null && center.longitude != null ? (
                      <span>
                        {center.latitude.toFixed(4)}, {center.longitude.toFixed(4)}
                      </span>
                    ) : (
                      <span>{t('centers.noCoords')}</span>
                    )}
                    <span className="text-neutral-300">·</span>
                    <span>
                      {center.coveredZoneIds.length > 0
                        ? center.coveredZoneIds.map(zoneName).join(', ')
                        : t('centers.noCoverage')}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-neutral-200 bg-white">
          <div className="flex items-center gap-2 border-b border-neutral-200 px-5 py-4">
            <MapPinned className="h-5 w-5 text-neutral-500" />
            <h2 className="font-semibold text-neutral-900">{t('centers.zonesTitle')}</h2>
          </div>

          <form
            onSubmit={zoneForm.handleSubmit((values) => saveZone.mutate(values))}
            className="border-b border-neutral-100 p-5"
          >
            <label className="text-sm font-medium text-neutral-700">
              {editingZone ? t('centers.zoneEdit', { name: editingZone.name }) : t('centers.zoneNew')}
              <input
                {...zoneForm.register('name')}
                className="mt-1.5 h-11 w-full rounded-lg border border-neutral-200 px-3.5 font-normal shadow-sm outline-none focus:border-neutral-500"
                placeholder={t('centers.zonePlaceholder')}
              />
              {zoneForm.formState.errors.name && (
                <span className="mt-1 block text-xs text-rose-600">{zoneForm.formState.errors.name.message}</span>
              )}
            </label>
            <div className="mt-3 flex gap-2">
              <PrimaryButton type="submit" fullWidth={false} loading={saveZone.isPending} className="h-10 px-3 text-xs">
                <Save className="h-3.5 w-3.5" />
                {saveZone.isPending ? t('centers.zoneSaving') : editingZone ? t('centers.zoneSave') : t('centers.zoneAdd')}
              </PrimaryButton>
              {editingZone && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingZone(null)
                    zoneForm.reset({ name: '' })
                  }}
                  className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                >
                  {t('centers.cancel')}
                </button>
              )}
            </div>
          </form>

          {zones.isPending ? (
            <p className="p-5 text-center text-sm text-neutral-500">{t('centers.zonesLoading')}</p>
          ) : zones.isError ? (
            <QueryErrorState message={t('centers.zonesError')} onRetry={() => zones.refetch()} />
          ) : (
            <ul className="divide-y divide-neutral-100">
              {(zones.data ?? []).map((zone) => (
                <li key={zone.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <span className="text-sm text-neutral-800">{zone.name}</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => startEditZone(zone)}
                      className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
                      aria-label={t('centers.zoneEditAria', { name: zone.name })}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={deleteZone.isPending}
                      onClick={() => deleteZone.mutate(zone.id)}
                      className="rounded-md p-1.5 text-rose-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40"
                      aria-label={t('centers.zoneDeleteAria', { name: zone.name })}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
