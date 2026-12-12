import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Plus, UserCog, UserPlus, X } from 'lucide-react'
import { actorsApi } from '../api/actors.api'
import { adminApi } from '../api/admin.api'
import { centersApi } from '../api/centers.api'
import { getApiErrorMessage } from '../api/http'
import { QueryErrorState } from '../components/ui/QueryErrorState'
import { useToast } from '../components/ui/Toast'
import { EmptyState } from '../components/ui/EmptyState'
import { PrimaryButton } from '../components/ui/PrimaryButton'
import { TextField } from '../components/ui/TextField'
import { coordinatorSchema, type CoordinatorFormValues } from '../features/actors/schemas'

/** Gestión de coordinadores logísticos. */
export function CoordinadoresPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const notify = useToast()
  const [formOpen, setFormOpen] = useState(false)
  const [actionError, setActionError] = useState('')
  const coordinators = useQuery({ queryKey: ['coordinators'], queryFn: adminApi.listCoordinators })
  const centers = useQuery({ queryKey: ['centers'], queryFn: centersApi.list })
  const centerNameById = useMemo(() => new Map((centers.data ?? []).map((center) => [center.id, center.name])), [centers.data])

  const form = useForm<CoordinatorFormValues>({
    resolver: zodResolver(coordinatorSchema),
    defaultValues: { email: '', password: '', firstName: '', lastName: '', specialty: '', authorizedCenterIds: [] },
  })

  const createCoordinator = useMutation({
    mutationFn: actorsApi.createCoordinator,
    onSuccess: async () => {
      notify(t('actors.coordinators.created'))
      await queryClient.invalidateQueries({ queryKey: ['coordinators'] })
      form.reset({ email: '', password: '', firstName: '', lastName: '', specialty: '', authorizedCenterIds: [] })
      setFormOpen(false)
      setActionError('')
    },
    onError: (error) =>
      setActionError(getApiErrorMessage(error, t('actors.coordinators.createError'))),
  })

  function toggleCenter(centerId: number) {
    const current = form.getValues('authorizedCenterIds')
    form.setValue('authorizedCenterIds', current.includes(centerId) ? current.filter((id) => id !== centerId) : [...current, centerId], { shouldDirty: true, shouldValidate: true })
  }

  const role = t('actors.coordinators.role')

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-neutral-500">{t('actors.eyebrow')}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-neutral-900">{t('actors.coordinators.title')}</h1>
          <p className="mt-1 text-sm text-neutral-500">{t('actors.coordinators.subtitle')}</p>
        </div>
        <button type="button" onClick={() => setFormOpen((o) => !o)} className="inline-flex items-center gap-2 rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-neutral-700">
          {formOpen ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {formOpen ? t('actors.closeForm') : t('actors.new', { role })}
        </button>
      </header>
      {actionError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{actionError}</p>}
      {formOpen && (
        <form onSubmit={form.handleSubmit((values) => { setActionError(''); createCoordinator.mutate(values) })} className="rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="mb-5 flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-neutral-500" />
            <h2 className="font-semibold text-neutral-900">{t('actors.coordinators.createTitle')}</h2>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <TextField label={t('actors.fields.firstName')} error={form.formState.errors.firstName} autoComplete="given-name" {...form.register('firstName')} />
            <TextField label={t('actors.fields.lastName')} error={form.formState.errors.lastName} autoComplete="family-name" {...form.register('lastName')} />
            <TextField label={t('actors.fields.email')} type="email" error={form.formState.errors.email} autoComplete="email" {...form.register('email')} />
            <TextField label={t('actors.fields.password')} type="password" error={form.formState.errors.password} autoComplete="new-password" {...form.register('password')} />
            <div className="md:col-span-2"><TextField label={t('actors.fields.specialty')} error={form.formState.errors.specialty} {...form.register('specialty')} /></div>
          </div>
          <div className="mt-4">
            <p className="text-sm font-medium text-neutral-700">{t('actors.centersAuthorized')}</p>
            {centers.isError ? <QueryErrorState message={t('actors.centersError')} onRetry={() => centers.refetch()} /> : <div className="mt-2 grid gap-2 sm:grid-cols-2">{(centers.data ?? []).map((center) => <label key={center.id} className="flex items-center gap-2 rounded-lg border border-neutral-200 px-3 py-2 text-sm"><input type="checkbox" checked={form.watch('authorizedCenterIds').includes(center.id)} onChange={() => toggleCenter(center.id)} />{center.name}</label>)}</div>}
          </div>
          <PrimaryButton type="submit" fullWidth={false} loading={createCoordinator.isPending} className="mt-5">
            {createCoordinator.isPending ? t('actors.creating') : t('actors.create', { role })}
          </PrimaryButton>
        </form>
      )}
      <section className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
        <div className="border-b border-neutral-200 px-5 py-4">
          <h2 className="flex items-center gap-2 font-semibold text-neutral-900">
            <UserCog className="h-4 w-4" /> {t('actors.coordinators.registered')}
          </h2>
        </div>
        {coordinators.isPending ? <p className="p-8 text-center text-sm text-neutral-500">{t('actors.coordinators.loading')}</p> : coordinators.isError ? <QueryErrorState message={t('actors.coordinators.error')} onRetry={() => coordinators.refetch()} /> : (coordinators.data ?? []).length === 0 ? <EmptyState icon={UserCog} titulo={t('actors.coordinators.emptyTitle')} descripcion={t('actors.coordinators.emptyDescription')} /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
                <tr>
                  <th className="px-5 py-3 font-medium">{t('actors.coordinators.columns.person')}</th>
                  <th className="px-5 py-3 font-medium">{t('actors.coordinators.columns.specialty')}</th>
                  <th className="px-5 py-3 font-medium">{t('actors.coordinators.columns.centers')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {(coordinators.data ?? []).map((c) => (
                  <tr key={c.id}>
                    <td className="px-5 py-4"><p className="font-medium text-neutral-900">{c.name}</p><p className="mt-1 text-xs text-neutral-500">{c.email}</p></td>
                    <td className="px-5 py-4 text-neutral-700">{c.specialty}</td>
                    <td className="px-5 py-4 text-neutral-500">{c.authorizedCenterIds.length ? c.authorizedCenterIds.map((id) => centerNameById.get(id) ?? t('actors.coordinators.centerPrefix', { id })).join(', ') : '—'}</td>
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
