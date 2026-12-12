// Panel de zonas: alta/edición en línea y borrado de cada zona.
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { MapPinned, Pencil, Save, Trash2 } from 'lucide-react'
import { centersApi, type Zone } from '../../api/centers.api'
import { getApiErrorMessage } from '../../api/http'
import { PrimaryButton } from '../../components/ui/PrimaryButton'
import { useToast } from '../../components/ui/Toast'
import { zoneSchema, type ZoneValues } from './schemas'

export function ZonesPanel({ zones }: { zones: Zone[] }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const notify = useToast()
  const [editingZone, setEditingZone] = useState<Zone | null>(null)
  const [actionError, setActionError] = useState('')

  const zoneForm = useForm<ZoneValues>({
    resolver: zodResolver(zoneSchema),
    defaultValues: { name: '' },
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

  function startEditZone(zone: Zone) {
    setEditingZone(zone)
    setActionError('')
    zoneForm.reset({ name: zone.name })
  }

  function cancelEditZone() {
    setEditingZone(null)
    zoneForm.reset({ name: '' })
  }

  return (
    <section className="rounded-2xl border border-neutral-200 bg-white">
      <div className="flex items-center gap-2 border-b border-neutral-200 px-5 py-4">
        <MapPinned className="h-5 w-5 text-neutral-500" />
        <h2 className="font-semibold text-neutral-900">{t('centers.zonesTitle')}</h2>
      </div>

      {actionError && (
        <p role="alert" className="m-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {actionError}
        </p>
      )}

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
              onClick={cancelEditZone}
              className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
            >
              {t('centers.cancel')}
            </button>
          )}
        </div>
      </form>

      <ul className="divide-y divide-neutral-100">
        {zones.map((zone) => (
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
    </section>
  )
}
