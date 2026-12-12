// src/pages/CentrosPage.tsx
// Pantalla administrativa de centros de distribución, zonas y cobertura.
// Cada bloque vive en su componente bajo features/centers.
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Plus, X } from 'lucide-react'
import { centersApi, type DistributionCenter } from '../api/centers.api'
import { QueryErrorState } from '../components/ui/QueryErrorState'
import { CenterForm } from '../features/centers/CenterForm'
import { CentersList } from '../features/centers/CentersList'
import { ZonesPanel } from '../features/centers/ZonesPanel'

export function CentrosPage() {
  const { t } = useTranslation()
  const [centerFormOpen, setCenterFormOpen] = useState(false)
  const [editingCenter, setEditingCenter] = useState<DistributionCenter | null>(null)

  const centers = useQuery({ queryKey: ['centers'], queryFn: centersApi.list })
  const zones = useQuery({ queryKey: ['zones'], queryFn: centersApi.listZones })

  function openCreateCenter() {
    setEditingCenter(null)
    setCenterFormOpen(true)
  }

  function openEditCenter(center: DistributionCenter) {
    setEditingCenter(center)
    setCenterFormOpen(true)
  }

  function closeCenterForm() {
    setEditingCenter(null)
    setCenterFormOpen(false)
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

      {centerFormOpen && (
        <CenterForm
          key={editingCenter?.id ?? 'new'}
          editingCenter={editingCenter}
          zones={zones.data ?? []}
          onClose={closeCenterForm}
        />
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(320px,0.6fr)]">
        {centers.isPending ? (
          <section className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
            <p className="p-8 text-center text-sm text-neutral-500">{t('centers.loading')}</p>
          </section>
        ) : centers.isError ? (
          <section className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
            <QueryErrorState message={t('centers.error')} onRetry={() => centers.refetch()} />
          </section>
        ) : (centers.data ?? []).length === 0 ? (
          <section className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
            <p className="p-8 text-center text-sm text-neutral-500">{t('centers.empty')}</p>
          </section>
        ) : (
          <CentersList centers={centers.data ?? []} zones={zones.data ?? []} onEdit={openEditCenter} />
        )}

        {zones.isPending ? (
          <section className="rounded-2xl border border-neutral-200 bg-white">
            <p className="p-5 text-center text-sm text-neutral-500">{t('centers.zonesLoading')}</p>
          </section>
        ) : zones.isError ? (
          <section className="rounded-2xl border border-neutral-200 bg-white">
            <QueryErrorState message={t('centers.zonesError')} onRetry={() => zones.refetch()} />
          </section>
        ) : (
          <ZonesPanel zones={zones.data ?? []} />
        )}
      </div>
    </div>
  )
}
