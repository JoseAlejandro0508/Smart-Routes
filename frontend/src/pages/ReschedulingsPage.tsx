import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, RefreshCw, Send } from 'lucide-react'
import { adminApi } from '../api/admin.api'
import { deliveriesApi } from '../api/deliveries.api'
import { getApiErrorMessage } from '../api/http'
import { QueryErrorState } from '../components/ui/QueryErrorState'
import { useToast } from '../components/ui/Toast'
import { reschedulingsApi, type ManualResolution } from '../api/reschedulings.api'
import { useAuth } from '../features/auth/AuthProvider'

const STATUS_KEYS = {
  Pending: 'reschedulings.status.Pending',
  InProgress: 'reschedulings.status.InProgress',
  Resolved: 'reschedulings.status.Resolved',
} as const
const RESULT_KEYS: Record<ManualResolution, string> = {
  Reassigned: 'reschedulings.results.Reassigned',
  Rescheduled: 'reschedulings.results.Rescheduled',
  ReturnedToWarehouse: 'reschedulings.results.ReturnedToWarehouse',
}

export function ReschedulingsPage() {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? 'es'
  const { user } = useAuth()
  const notify = useToast()
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const [selectedRouteId, setSelectedRouteId] = useState<number>(0)
  const [selectedOrderId, setSelectedOrderId] = useState<number>(0)
  const [resolverCoordinatorId, setResolverCoordinatorId] = useState('')
  const [formError, setFormError] = useState('')
  const [resolutionError, setResolutionError] = useState('')

  const requests = useQuery({ queryKey: ['reschedulings'], queryFn: reschedulingsApi.list })
  const assignedRoutes = useQuery({
    queryKey: ['assigned-routes'],
    queryFn: deliveriesApi.listAssignedRoutes,
    enabled: user?.role === 'DeliveryPerson',
  })
  const coordinators = useQuery({
    queryKey: ['coordinators'],
    queryFn: adminApi.listCoordinators,
    enabled: user?.role === 'DeliveryPerson',
  })

  const createRequest = useMutation({
    mutationFn: reschedulingsApi.create,
    onSuccess: async () => {
      notify(t('reschedulings.sent'))
      await queryClient.invalidateQueries({ queryKey: ['reschedulings'] })
      setReason('')
      setFormError('')
    },
    onError: (error) => setFormError(getApiErrorMessage(error, t('reschedulings.sendError'))),
  })

  const resolveRequest = useMutation({
    mutationFn: ({ id, result }: { id: number; result: ManualResolution }) => reschedulingsApi.resolve(id, result),
    onSuccess: async () => {
      setResolutionError('')
      notify(t('reschedulings.resolved'))
      await queryClient.invalidateQueries({ queryKey: ['reschedulings'] })
    },
    onError: (error) => setResolutionError(getApiErrorMessage(error, t('reschedulings.resolveError'))),
  })

  const routeOptions = assignedRoutes.data ?? []
  const selectedRoute = routeOptions.find((r) => r.routeId === selectedRouteId) ?? routeOptions[0]
  const orderOptions = selectedRoute?.stops ?? []

  const coordinatorOptions = coordinators.data ?? []

  function submitRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const routeId = selectedRouteId || selectedRoute?.routeId || 0
    const orderId = selectedOrderId || orderOptions[0]?.orderId || 0
    if (!reason.trim() || !routeId || !orderId || !resolverCoordinatorId) {
      setFormError(t('reschedulings.selectAll'))
      return
    }
    setFormError('')
    createRequest.mutate({ routeId, orderId, reason: reason.trim(), resolverCoordinatorId })
  }

  function confirmResolution(id: number, result: ManualResolution) {
    if (!window.confirm(t('reschedulings.confirm', { result: t(RESULT_KEYS[result]) }))) return
    setResolutionError('')
    resolveRequest.mutate({ id, result })
  }

  const visibleRequests = requests.data ?? []

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-medium text-neutral-500">{t('reschedulings.eyebrow')}</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-neutral-900">{t('reschedulings.title')}</h1>
        <p className="mt-1 text-sm text-neutral-500">{t('reschedulings.subtitle')}</p>
      </header>

      {user?.role === 'DeliveryPerson' && (
        <form onSubmit={submitRequest} className="rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="flex items-center gap-2"><Send className="h-5 w-5 text-neutral-500" /><h2 className="font-semibold text-neutral-900">{t('reschedulings.requestTitle')}</h2></div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-neutral-700">{t('reschedulings.route')}
              <select value={String(selectedRouteId || selectedRoute?.routeId || '')} onChange={(e) => { const id = Number(e.target.value); setSelectedRouteId(id); setSelectedOrderId(0) }} className="mt-1.5 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3.5 font-normal outline-none focus:border-neutral-500">
                <option value="">{t('reschedulings.routeSelect')}</option>
                {routeOptions.map((route) => <option key={route.routeId} value={route.routeId}>#{route.routeId} · {route.centerName}</option>)}
              </select>
            </label>
            {assignedRoutes.isError && <QueryErrorState message={t('reschedulings.routesError')} onRetry={() => assignedRoutes.refetch()} />}
            <label className="text-sm font-medium text-neutral-700">{t('reschedulings.order')}
              <select value={String(selectedOrderId || orderOptions[0]?.orderId || '')} onChange={(e) => setSelectedOrderId(Number(e.target.value))} className="mt-1.5 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3.5 font-normal outline-none focus:border-neutral-500">
                <option value="">{t('reschedulings.orderSelect')}</option>
                {orderOptions.map((stop) => <option key={stop.orderId} value={stop.orderId}>#{stop.orderId} · {stop.description}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-neutral-700 sm:col-span-2">{t('reschedulings.coordinator')}
              <select value={resolverCoordinatorId} onChange={(e) => setResolverCoordinatorId(e.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3.5 font-normal outline-none focus:border-neutral-500">
                <option value="">{t('reschedulings.coordinatorSelect')}</option>
                {coordinatorOptions.map((coord) => <option key={coord.id} value={coord.id}>{coord.name} ({coord.email})</option>)}
              </select>
            </label>
            {coordinators.isError && <div className="sm:col-span-2"><QueryErrorState message={t('reschedulings.coordinatorsError')} onRetry={() => coordinators.refetch()} /></div>}
          </div>
          <label className="mt-4 block text-sm font-medium text-neutral-700">{t('reschedulings.reason')}
            <textarea value={reason} onChange={(event) => setReason(event.target.value)} placeholder={t('reschedulings.reasonPlaceholder')} className="mt-1.5 min-h-24 w-full rounded-lg border border-neutral-200 px-3 py-2 font-normal outline-none focus:border-neutral-500" />
          </label>
          {formError && <p role="alert" className="mt-3 text-sm text-rose-600">{formError}</p>}
          <button type="submit" disabled={createRequest.isPending || assignedRoutes.isPending || assignedRoutes.isError || coordinators.isPending || coordinators.isError} className="mt-4 rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-neutral-700 disabled:opacity-50">{createRequest.isPending ? t('reschedulings.sending') : t('reschedulings.send')}</button>
        </form>
      )}

      <section className="rounded-2xl border border-neutral-200 bg-white">
        <div className="border-b border-neutral-200 p-5"><h2 className="font-semibold text-neutral-900">{t('reschedulings.listTitle')}</h2></div>
        {requests.isPending ? <p className="p-8 text-center text-sm text-neutral-500" role="status">{t('reschedulings.loading')}</p> : requests.isError ? (
          <div className="p-8 text-center">
            <p className="text-sm text-rose-700">{t('reschedulings.error')}</p>
            <button type="button" onClick={() => requests.refetch()} className="mt-3 rounded-lg border border-neutral-200 px-3 py-1.5 text-sm font-medium hover:bg-neutral-50">{t('reschedulings.retry')}</button>
          </div>
        ) : visibleRequests.length === 0 ? <p className="p-8 text-center text-sm text-neutral-500">{t('reschedulings.empty')}</p> : (
          <div className="divide-y divide-neutral-100">
            {visibleRequests.map((request) => (
              <div key={request.id} className="flex flex-wrap items-start justify-between gap-4 p-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-neutral-900">{t('reschedulings.routeOrder', { routeId: request.routeId, orderId: request.orderId, description: request.orderDescription })}</p>
                    <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">{t(STATUS_KEYS[request.status])}</span>
                  </div>
                  <p className="mt-2 text-sm text-neutral-600">{request.reason}</p>
                  <p className="mt-1 text-xs text-neutral-500">{t('reschedulings.requested', { date: new Date(request.requestDate).toLocaleString(locale) })}</p>
                  <p className="mt-1 text-xs text-neutral-500">{t('reschedulings.assignedCoordinator', { name: request.resolverCoordinatorName || t('reschedulings.coordinatorFallback') })}</p>
                  {request.manualResult && <p className="mt-2 text-sm text-emerald-700">{t('reschedulings.result', { result: t(RESULT_KEYS[request.manualResult]) })}</p>}
                </div>
                {user?.role === 'LogisticsCoordinator' && request.resolverCoordinatorId === user.id && request.status !== 'Resolved' && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={resolveRequest.isPending} onClick={() => confirmResolution(request.id, 'Reassigned')} className="inline-flex items-center gap-1 rounded-lg bg-neutral-900 px-3 py-2 text-xs font-semibold text-white hover:bg-neutral-700 disabled:opacity-50"><CheckCircle2 className="h-3.5 w-3.5" /> {t('reschedulings.reassign')}</button>
                    <button type="button" disabled={resolveRequest.isPending} onClick={() => confirmResolution(request.id, 'Rescheduled')} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"><RefreshCw className="mr-1 inline h-3.5 w-3.5" /> {t('reschedulings.reschedule')}</button>
                    <button type="button" disabled={resolveRequest.isPending} onClick={() => confirmResolution(request.id, 'ReturnedToWarehouse')} className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">{t('reschedulings.return')}</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        {resolutionError && <p role="alert" className="border-t border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-700">{resolutionError}</p>}
      </section>
    </div>
  )
}
