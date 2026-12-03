import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, RefreshCw, Send } from 'lucide-react'
import { adminApi } from '../api/admin.api'
import { deliveriesApi } from '../api/deliveries.api'
import { getApiErrorMessage } from '../api/http'
import { QueryErrorState } from '../components/ui/QueryErrorState'
import { useToast } from '../components/ui/Toast'
import { reschedulingsApi, type ManualResolution } from '../api/reschedulings.api'
import { useAuth } from '../features/auth/AuthProvider'

const statusLabels = { Pending: 'Pendiente', InProgress: 'En proceso', Resolved: 'Resuelta' } as const
const resultLabels: Record<ManualResolution, string> = { Reassigned: 'Reasignado', Rescheduled: 'Reprogramado', ReturnedToWarehouse: 'Devuelto al almacén' }

export function ReschedulingsPage() {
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
      notify('Solicitud de reprogramación enviada')
      await queryClient.invalidateQueries({ queryKey: ['reschedulings'] })
      setReason('')
      setFormError('')
    },
    onError: (error) => setFormError(getApiErrorMessage(error, 'No se pudo enviar la solicitud.')),
  })

  const resolveRequest = useMutation({
    mutationFn: ({ id, result }: { id: number; result: ManualResolution }) => reschedulingsApi.resolve(id, result),
    onSuccess: async () => {
      setResolutionError('')
      notify('Solicitud resuelta correctamente')
      await queryClient.invalidateQueries({ queryKey: ['reschedulings'] })
    },
    onError: (error) => setResolutionError(getApiErrorMessage(error, 'No se pudo resolver la solicitud.')),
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
      setFormError('Selecciona ruta, pedido, coordinador y escribe el motivo.')
      return
    }
    setFormError('')
    createRequest.mutate({ routeId, orderId, reason: reason.trim(), resolverCoordinatorId })
  }

  function confirmResolution(id: number, result: ManualResolution) {
    if (!window.confirm(`¿Confirmas la resolución: ${resultLabels[result]}?`)) return
    setResolutionError('')
    resolveRequest.mutate({ id, result })
  }

  const visibleRequests = requests.data ?? []

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-medium text-neutral-500">Seguimiento</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-neutral-900">Reprogramaciones</h1>
        <p className="mt-1 text-sm text-neutral-500">Solicita o resuelve cambios de entrega dejando trazabilidad.</p>
      </header>

      {user?.role === 'DeliveryPerson' && (
        <form onSubmit={submitRequest} className="rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="flex items-center gap-2"><Send className="h-5 w-5 text-neutral-500" /><h2 className="font-semibold text-neutral-900">Solicitar reprogramación</h2></div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-neutral-700">Ruta
              <select value={String(selectedRouteId || selectedRoute?.routeId || '')} onChange={(e) => { const id = Number(e.target.value); setSelectedRouteId(id); setSelectedOrderId(0) }} className="mt-1.5 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3.5 font-normal outline-none focus:border-neutral-500">
                <option value="">Selecciona una ruta</option>
                {routeOptions.map((route) => <option key={route.routeId} value={route.routeId}>#{route.routeId} · {route.centerName}</option>)}
              </select>
            </label>
            {assignedRoutes.isError && <QueryErrorState message="No se pudieron cargar tus rutas asignadas." onRetry={() => assignedRoutes.refetch()} />}
            <label className="text-sm font-medium text-neutral-700">Pedido
              <select value={String(selectedOrderId || orderOptions[0]?.orderId || '')} onChange={(e) => setSelectedOrderId(Number(e.target.value))} className="mt-1.5 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3.5 font-normal outline-none focus:border-neutral-500">
                <option value="">Selecciona un pedido</option>
                {orderOptions.map((stop) => <option key={stop.orderId} value={stop.orderId}>#{stop.orderId} · {stop.description}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-neutral-700 sm:col-span-2">Coordinador resolutor
              <select value={resolverCoordinatorId} onChange={(e) => setResolverCoordinatorId(e.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3.5 font-normal outline-none focus:border-neutral-500">
                <option value="">Selecciona un coordinador</option>
                {coordinatorOptions.map((coord) => <option key={coord.id} value={coord.id}>{coord.name} ({coord.email})</option>)}
              </select>
            </label>
            {coordinators.isError && <div className="sm:col-span-2"><QueryErrorState message="No se pudieron cargar los coordinadores." onRetry={() => coordinators.refetch()} /></div>}
          </div>
          <label className="mt-4 block text-sm font-medium text-neutral-700">Motivo
            <textarea value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Describe por qué necesitas reprogramar la entrega" className="mt-1.5 min-h-24 w-full rounded-lg border border-neutral-200 px-3 py-2 font-normal outline-none focus:border-neutral-500" />
          </label>
          {formError && <p role="alert" className="mt-3 text-sm text-rose-600">{formError}</p>}
          <button type="submit" disabled={createRequest.isPending || assignedRoutes.isPending || assignedRoutes.isError || coordinators.isPending || coordinators.isError} className="mt-4 rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-neutral-700 disabled:opacity-50">{createRequest.isPending ? 'Enviando…' : 'Enviar solicitud'}</button>
        </form>
      )}

      <section className="rounded-2xl border border-neutral-200 bg-white">
        <div className="border-b border-neutral-200 p-5"><h2 className="font-semibold text-neutral-900">Solicitudes registradas</h2></div>
        {requests.isPending ? <p className="p-8 text-center text-sm text-neutral-500" role="status">Cargando solicitudes…</p> : requests.isError ? (
          <div className="p-8 text-center">
            <p className="text-sm text-rose-700">No se pudieron cargar las solicitudes.</p>
            <button type="button" onClick={() => requests.refetch()} className="mt-3 rounded-lg border border-neutral-200 px-3 py-1.5 text-sm font-medium hover:bg-neutral-50">Reintentar</button>
          </div>
        ) : visibleRequests.length === 0 ? <p className="p-8 text-center text-sm text-neutral-500">No hay solicitudes registradas.</p> : (
          <div className="divide-y divide-neutral-100">
            {visibleRequests.map((request) => (
              <div key={request.id} className="flex flex-wrap items-start justify-between gap-4 p-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-neutral-900">Ruta #{request.routeId} · Pedido #{request.orderId} · {request.orderDescription}</p>
                    <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">{statusLabels[request.status]}</span>
                  </div>
                  <p className="mt-2 text-sm text-neutral-600">{request.reason}</p>
                  <p className="mt-1 text-xs text-neutral-500">Solicitada: {new Date(request.requestDate).toLocaleString('es-ES')}</p>
                  <p className="mt-1 text-xs text-neutral-500">Coordinador asignado: {request.resolverCoordinatorName || 'Coordinador'}</p>
                  {request.manualResult && <p className="mt-2 text-sm text-emerald-700">Resultado: {resultLabels[request.manualResult]}</p>}
                </div>
                {user?.role === 'LogisticsCoordinator' && request.resolverCoordinatorId === user.id && request.status !== 'Resolved' && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={resolveRequest.isPending} onClick={() => confirmResolution(request.id, 'Reassigned')} className="inline-flex items-center gap-1 rounded-lg bg-neutral-900 px-3 py-2 text-xs font-semibold text-white hover:bg-neutral-700 disabled:opacity-50"><CheckCircle2 className="h-3.5 w-3.5" /> Reasignar</button>
                    <button type="button" disabled={resolveRequest.isPending} onClick={() => confirmResolution(request.id, 'Rescheduled')} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"><RefreshCw className="mr-1 inline h-3.5 w-3.5" /> Reprogramar</button>
                    <button type="button" disabled={resolveRequest.isPending} onClick={() => confirmResolution(request.id, 'ReturnedToWarehouse')} className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">Devolver</button>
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
