import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ClipboardCheck, Plus, UserPlus, X } from 'lucide-react'
import { actorsApi } from '../api/actors.api'
import { adminApi } from '../api/admin.api'
import { getApiErrorMessage } from '../api/http'
import { QueryErrorState } from '../components/ui/QueryErrorState'
import { useToast } from '../components/ui/Toast'
import { EmptyState } from '../components/ui/EmptyState'
import { PrimaryButton } from '../components/ui/PrimaryButton'
import { TextField } from '../components/ui/TextField'
import { supervisorSchema, type SupervisorFormValues } from '../features/actors/schemas'

/** Gestión de supervisores de operaciones. */
export function SupervisoresPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const notify = useToast()
  const [formOpen, setFormOpen] = useState(false)
  const [actionError, setActionError] = useState('')
  const supervisors = useQuery({ queryKey: ['supervisors'], queryFn: adminApi.listSupervisors })

  const form = useForm<SupervisorFormValues>({
    resolver: zodResolver(supervisorSchema),
    defaultValues: { email: '', password: '', firstName: '', lastName: '', controlArea: '' },
  })

  const createSupervisor = useMutation({
    mutationFn: actorsApi.createSupervisor,
    onSuccess: async () => {
      notify(t('actors.supervisors.created'))
      await queryClient.invalidateQueries({ queryKey: ['supervisors'] })
      form.reset({ email: '', password: '', firstName: '', lastName: '', controlArea: '' })
      setFormOpen(false)
      setActionError('')
    },
    onError: (error) =>
      setActionError(getApiErrorMessage(error, t('actors.supervisors.createError'))),
  })

  const role = t('actors.supervisors.role')

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-neutral-500">{t('actors.eyebrow')}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-neutral-900">{t('actors.supervisors.title')}</h1>
          <p className="mt-1 text-sm text-neutral-500">{t('actors.supervisors.subtitle')}</p>
        </div>
        <button type="button" onClick={() => setFormOpen((o) => !o)} className="inline-flex items-center gap-2 rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-neutral-700">
          {formOpen ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {formOpen ? t('actors.closeForm') : t('actors.new', { role })}
        </button>
      </header>
      {actionError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{actionError}</p>}
      {formOpen && (
        <form onSubmit={form.handleSubmit((values) => { setActionError(''); createSupervisor.mutate(values) })} className="rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="mb-5 flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-neutral-500" />
            <h2 className="font-semibold text-neutral-900">{t('actors.supervisors.createTitle')}</h2>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <TextField label={t('actors.fields.firstName')} error={form.formState.errors.firstName} autoComplete="given-name" {...form.register('firstName')} />
            <TextField label={t('actors.fields.lastName')} error={form.formState.errors.lastName} autoComplete="family-name" {...form.register('lastName')} />
            <TextField label={t('actors.fields.email')} type="email" error={form.formState.errors.email} autoComplete="email" {...form.register('email')} />
            <TextField label={t('actors.fields.password')} type="password" error={form.formState.errors.password} autoComplete="new-password" {...form.register('password')} />
            <div className="md:col-span-2"><TextField label={t('actors.fields.controlArea')} error={form.formState.errors.controlArea} {...form.register('controlArea')} /></div>
          </div>
          <PrimaryButton type="submit" fullWidth={false} loading={createSupervisor.isPending} className="mt-5">
            {createSupervisor.isPending ? t('actors.creating') : t('actors.create', { role })}
          </PrimaryButton>
        </form>
      )}
      <section className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
        <div className="border-b border-neutral-200 px-5 py-4">
          <h2 className="flex items-center gap-2 font-semibold text-neutral-900">
            <ClipboardCheck className="h-4 w-4" /> {t('actors.supervisors.registered')}
          </h2>
        </div>
        {supervisors.isPending ? <p className="p-8 text-center text-sm text-neutral-500">{t('actors.supervisors.loading')}</p> : supervisors.isError ? <QueryErrorState message={t('actors.supervisors.error')} onRetry={() => supervisors.refetch()} /> : (supervisors.data ?? []).length === 0 ? <EmptyState icon={ClipboardCheck} titulo={t('actors.supervisors.emptyTitle')} descripcion={t('actors.supervisors.emptyDescription')} /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
                <tr>
                  <th className="px-5 py-3 font-medium">{t('actors.supervisors.columns.person')}</th>
                  <th className="px-5 py-3 font-medium">{t('actors.supervisors.columns.controlArea')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {(supervisors.data ?? []).map((s) => (
                  <tr key={s.id}>
                    <td className="px-5 py-4"><p className="font-medium text-neutral-900">{s.name}</p><p className="mt-1 text-xs text-neutral-500">{s.email}</p></td>
                    <td className="px-5 py-4 text-neutral-700">{s.controlArea}</td>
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
