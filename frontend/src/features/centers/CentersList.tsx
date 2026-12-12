// Listado de centros de distribución con acciones de edición y borrado.
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Building2, MapPinned, Pencil, Trash2 } from 'lucide-react'
import { centersApi, type DistributionCenter, type Zone } from '../../api/centers.api'
import { getApiErrorMessage } from '../../api/http'
import { useToast } from '../../components/ui/Toast'

interface CentersListProps {
  centers: DistributionCenter[]
  zones: Zone[]
  onEdit: (center: DistributionCenter) => void
}

export function CentersList({ centers, zones, onEdit }: CentersListProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const notify = useToast()
  const [actionError, setActionError] = useState('')

  const deleteCenter = useMutation({
    mutationFn: centersApi.remove,
    onSuccess: async () => {
      notify(t('centers.deleted'))
      await queryClient.invalidateQueries({ queryKey: ['centers'] })
    },
    onError: (error) => setActionError(getApiErrorMessage(error, t('centers.deleteError'))),
  })

  function zoneName(zoneId: number) {
    return zones.find((zone) => zone.id === zoneId)?.name ?? t('centers.zonePrefix', { id: zoneId })
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
      <div className="flex items-center gap-2 border-b border-neutral-200 px-5 py-4">
        <Building2 className="h-5 w-5 text-neutral-500" />
        <h2 className="font-semibold text-neutral-900">{t('centers.centersTitle')}</h2>
      </div>

      {actionError && (
        <p role="alert" className="m-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {actionError}
        </p>
      )}

      <div className="divide-y divide-neutral-100">
        {centers.map((center) => (
          <article key={center.id} className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold text-neutral-900">{center.name}</h3>
                <p className="mt-1 text-sm text-neutral-500">{center.logisticsProgram}</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onEdit(center)}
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
    </section>
  )
}
