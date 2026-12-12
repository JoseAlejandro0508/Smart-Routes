// Formulario de alta/edición de un centro de distribución con su cobertura de zonas.
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Building2, Save } from 'lucide-react'
import { centersApi, type CenterPayload, type DistributionCenter, type Zone } from '../../api/centers.api'
import { getApiErrorMessage } from '../../api/http'
import { PrimaryButton } from '../../components/ui/PrimaryButton'
import { TextField } from '../../components/ui/TextField'
import { useToast } from '../../components/ui/Toast'
import { centerSchema, type CenterValues } from './schemas'
import { useState } from 'react'

const emptyCenter: CenterValues = {
  name: '',
  logisticsProgram: '',
  latitude: undefined,
  longitude: undefined,
  coveredZoneIds: [],
}

interface CenterFormProps {
  editingCenter: DistributionCenter | null
  zones: Zone[]
  onClose: () => void
}

export function CenterForm({ editingCenter, zones, onClose }: CenterFormProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const notify = useToast()
  const [formError, setFormError] = useState('')

  const centerForm = useForm<CenterValues>({
    resolver: zodResolver(centerSchema),
    defaultValues: editingCenter
      ? {
          name: editingCenter.name,
          logisticsProgram: editingCenter.logisticsProgram,
          latitude: editingCenter.latitude ?? undefined,
          longitude: editingCenter.longitude ?? undefined,
          coveredZoneIds: editingCenter.coveredZoneIds,
        }
      : emptyCenter,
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
      onClose()
    },
    onError: (error) => setFormError(getApiErrorMessage(error, t('centers.saveError'))),
  })

  const selectedZoneIds = centerForm.watch('coveredZoneIds')

  function toggleZone(zoneId: number) {
    const next = selectedZoneIds.includes(zoneId)
      ? selectedZoneIds.filter((id) => id !== zoneId)
      : [...selectedZoneIds, zoneId]
    centerForm.setValue('coveredZoneIds', next, { shouldValidate: true })
  }

  return (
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
          {zones.map((zone) => (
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

      {formError && (
        <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {formError}
        </p>
      )}

      <div className="mt-5 flex gap-3">
        <PrimaryButton type="submit" fullWidth={false} loading={saveCenter.isPending}>
          <Save className="h-4 w-4" />
          {saveCenter.isPending ? t('centers.saving') : editingCenter ? t('centers.save') : t('centers.register')}
        </PrimaryButton>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-neutral-200 px-4 py-2.5 text-sm font-semibold text-neutral-700 hover:bg-neutral-50"
        >
          {t('centers.cancel')}
        </button>
      </div>
    </form>
  )
}
