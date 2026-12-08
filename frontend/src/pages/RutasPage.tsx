import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, CheckCircle2, Gauge, MapPinned, Package, Plus, Route as RouteIcon, User, X } from 'lucide-react'
import { adminApi } from '../api/admin.api'
import { balanceCriteriaApi } from '../api/balance-criteria.api'
import { centersApi } from '../api/centers.api'
import { getApiErrorMessage } from '../api/http'
import {
  routesApi,
  type AddReviewPayload,
  type GenerateRoutePayload,
  type Route,
  type RouteStatus,
} from '../api/routes.api'
import { useAuth } from '../features/auth/AuthProvider'
import { generateRouteSchema, type GenerateRouteValues } from '../features/routes/schemas'
import { DeliveryRoutePage } from './DeliveryRoutePage'
import { RouteMap } from '../components/RouteMap'
import { QueryErrorState } from '../components/ui/QueryErrorState'
import { PrimaryButton } from '../components/ui/PrimaryButton'
import { TextField } from '../components/ui/TextField'
import { useToast } from '../components/ui/Toast'

type ViewState = RouteStatus | 'all'

const stateLabels: Record<RouteStatus, string> = {
  PendingApproval: 'Pendiente de aprobación',
  Approved: 'Aprobada',
  Rejected: 'Rechazada',
  InModification: 'En modificación',
}

const stateTone: Record<RouteStatus, string> = {
  PendingApproval: 'bg-amber-50 text-amber-700',
  Approved: 'bg-emerald-50 text-emerald-700',
  Rejected: 'bg-rose-50 text-rose-700',
  InModification: 'bg-blue-50 text-blue-700',
}

function StatusBadge({ state }: { state: RouteStatus }) {
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${stateTone[state]}`}>{stateLabels[state]}</span>
}

function formatDate(value: string) {
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' })
}

/** Pantalla de rutas: planificación/revisión o vista de reparto según el rol. */
export function RutasPage() {
  const { user } = useAuth()
  if (user?.role === 'DeliveryPerson') return <DeliveryRoutePage />
  return <RoutePlanningPage />
}

function RoutePlanningPage() {
  const { user } = useAuth()
  const notify = useToast()
  const queryClient = useQueryClient()
  const [stateFilter, setStateFilter] = useState<ViewState>('all')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [formError, setFormError] = useState('')
  const [reviewObservation, setReviewObservation] = useState('')
  const [reviewError, setReviewError] = useState('')
  const [reconfigCriterionId, setReconfigCriterionId] = useState<number | ''>('')

  const form = useForm<GenerateRouteValues>({
    resolver: zodResolver(generateRouteSchema),
    defaultValues: {
      scheduledDate: new Date().toISOString().slice(0, 16),
      deliveryPersonId: '',
      distributionCenterId: 0,
      balanceCriterionId: 0,
    },
  })

  const routeQueryKey = ['routes', stateFilter]
  const routes = useQuery({
    queryKey: routeQueryKey,
    queryFn: () => routesApi.list(stateFilter === 'all' ? {} : { status: stateFilter }),
  })

  const list = routes.data ?? []
  const selectedRoute: Route | undefined = list.find((route) => route.id === selectedId) ?? list[0]
  const routeMap = useQuery({
    queryKey: ['route-map', selectedRoute?.id],
    queryFn: () => routesApi.getMap(selectedRoute!.id),
    enabled: Boolean(selectedRoute?.id),
  })

  const centers = useQuery({ queryKey: ['my-centers'], queryFn: centersApi.listMine, enabled: user?.role === 'LogisticsCoordinator' })
  const criteria = useQuery({ queryKey: ['balance-criteria'], queryFn: balanceCriteriaApi.list })
  const deliveryPersons = useQuery({
    queryKey: ['delivery-persons'],
    queryFn: adminApi.listDeliveryPersons,
    enabled: user?.role === 'LogisticsCoordinator' || user?.role === 'Administrator',
  })

  const generateRoute = useMutation({
    mutationFn: (payload: GenerateRoutePayload) => routesApi.generate(payload),
    onSuccess: async (created) => {
      notify('Ruta generada correctamente')
      await queryClient.invalidateQueries({ queryKey: ['routes'] })
      setSelectedId(created.routeId)
      setFormOpen(false)
      setFormError('')
      form.reset({
        scheduledDate: new Date().toISOString().slice(0, 16),
        deliveryPersonId: '',
        distributionCenterId: 0,
        balanceCriterionId: 0,
      })
    },
    onError: (error) => setFormError(getApiErrorMessage(error, 'No se pudo generar la ruta.')),
  })

  const addReview = useMutation({
    mutationFn: (payload: AddReviewPayload) => routesApi.addReview(payload),
    onSuccess: async () => {
      notify('Revisión registrada correctamente')
      await queryClient.invalidateQueries({ queryKey: ['routes'] })
      setReviewError('')
      setReconfigCriterionId('')
    },
    onError: (error) => setReviewError(getApiErrorMessage(error, 'No se pudo registrar la revisión.')),
  })

  const selectedCriterion = useMemo(
    () => (criteria.data ?? []).find((criterion) => criterion.id === form.watch('balanceCriterionId')),
    [criteria.data, form.watch('balanceCriterionId')],
  )

  function submitGeneration(values: GenerateRouteValues) {
    setFormError('')
    generateRoute.mutate(values)
  }

  function submitReview(decision: 'Approved' | 'Rejected') {
    if (!selectedRoute) return
    if (decision === 'Rejected' && !reviewObservation.trim()) {
      setReviewError('Escribe una observación antes de rechazar la ruta.')
      return
    }
    addReview.mutate({
      routeId: selectedRoute.id,
      decision,
      observations: reviewObservation.trim() || undefined,
      ...(decision === 'Rejected' && reconfigCriterionId ? { balanceCritertiaId: Number(reconfigCriterionId) } : {}),
    })
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-neutral-500">Operación</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-neutral-900">Rutas de reparto</h1>
          <p className="mt-1 text-sm text-neutral-500">Genera, consulta y revisa rutas con datos reales del backend.</p>
        </div>
        {user?.role === 'LogisticsCoordinator' && (
          <button
            type="button"
            onClick={() => setFormOpen((open) => !open)}
            className="inline-flex items-center gap-2 rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-neutral-700"
          >
            {formOpen ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {formOpen ? 'Cerrar formulario' : 'Generar ruta'}
          </button>
        )}
      </header>

      {formOpen && (
        <form onSubmit={form.handleSubmit(submitGeneration)} className="rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="mb-5 flex items-center gap-2"><RouteIcon className="h-5 w-5 text-neutral-500" /><h2 className="font-semibold text-neutral-900">Generar nueva ruta</h2></div>
          <div className="grid gap-4 md:grid-cols-2">
            <TextField label="Fecha programada" type="datetime-local" error={form.formState.errors.scheduledDate} {...form.register('scheduledDate')} />
            <label className="text-sm font-medium text-neutral-700">Centro de distribución
              <select
                {...form.register('distributionCenterId', { valueAsNumber: true })}
                disabled={centers.isPending || centers.isError || !centers.data?.length}
                aria-invalid={Boolean(form.formState.errors.distributionCenterId)}
                aria-describedby={form.formState.errors.distributionCenterId ? 'route-center-error' : undefined}
                className="mt-1.5 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3.5 font-normal outline-none focus:border-neutral-500"
              >
                <option value="">{centers.isPending ? 'Cargando centros…' : centers.isError ? 'Centros no disponibles para este rol' : 'Selecciona un centro'}</option>
                {(centers.data ?? []).map((center) => <option key={center.id} value={center.id}>{center.name}</option>)}
              </select>
              {form.formState.errors.distributionCenterId && (
                <span id="route-center-error" className="mt-1 block text-xs text-rose-600">{form.formState.errors.distributionCenterId.message}</span>
              )}
            </label>
            <label className="text-sm font-medium text-neutral-700">Repartidor
              <select
                {...form.register('deliveryPersonId')}
                aria-invalid={Boolean(form.formState.errors.deliveryPersonId)}
                aria-describedby={form.formState.errors.deliveryPersonId ? 'route-delivery-person-error' : undefined}
                className="mt-1.5 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3.5 font-normal outline-none focus:border-neutral-500"
              >
                <option value="">Selecciona un repartidor</option>
                {(deliveryPersons.data ?? []).map((person) => <option key={person.id} value={person.id}>{person.name} ({person.email})</option>)}
              </select>
              {form.formState.errors.deliveryPersonId && (
                <span id="route-delivery-person-error" className="mt-1 block text-xs text-rose-600">{form.formState.errors.deliveryPersonId.message}</span>
              )}
              {deliveryPersons.isError && <button type="button" onClick={() => deliveryPersons.refetch()} className="mt-1 text-xs text-rose-700 underline underline-offset-2">No se pudieron cargar repartidores. Reintentar</button>}
            </label>
            <label className="text-sm font-medium text-neutral-700">Criterio de equilibrio
              <select
                {...form.register('balanceCriterionId', { valueAsNumber: true })}
                aria-invalid={Boolean(form.formState.errors.balanceCriterionId)}
                aria-describedby={form.formState.errors.balanceCriterionId ? 'route-balance-criterion-error' : undefined}
                className="mt-1.5 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3.5 font-normal outline-none focus:border-neutral-500"
              >
                <option value="">Selecciona un criterio</option>
                {(criteria.data ?? []).map((criterion) => <option key={criterion.id} value={criterion.id}>{criterion.name}</option>)}
              </select>
              {form.formState.errors.balanceCriterionId && (
                <span id="route-balance-criterion-error" className="mt-1 block text-xs text-rose-600">{form.formState.errors.balanceCriterionId.message}</span>
              )}
              {criteria.isError && <button type="button" onClick={() => criteria.refetch()} className="mt-1 text-xs text-rose-700 underline underline-offset-2">No se pudieron cargar criterios. Reintentar</button>}
            </label>
          </div>

          {selectedCriterion && (
            <div className="mt-4 rounded-xl bg-neutral-50 p-4">
              <h3 className="text-sm font-semibold text-neutral-900">Parámetros del criterio seleccionado</h3>
              <ul className="mt-2 space-y-1 text-sm text-neutral-700">
                {selectedCriterion.parameters.map((param) => (
                  <li key={param.id}>• {param.name}: {param.metric} {param.operator} {param.appliedValue}{param.targetDeliveryType ? ` (${param.targetDeliveryType})` : ''}</li>
                ))}
              </ul>
            </div>
          )}

          {formError && <p role="alert" className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{formError}</p>}
          {centers.isError && <p role="alert" className="mt-4 text-sm text-rose-700">{getApiErrorMessage(centers.error, 'El backend no permite consultar centros a este rol.')}</p>}
          <PrimaryButton type="submit" fullWidth={false} loading={generateRoute.isPending} disabled={centers.isPending || centers.isError || !centers.data?.length} className="mt-5">{generateRoute.isPending ? 'Generando…' : 'Generar ruta'}</PrimaryButton>
        </form>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-neutral-500">{list.length} rutas encontradas</p>
        <label className="flex items-center gap-2 text-sm text-neutral-600"><span>Estado</span>
          <select value={stateFilter} onChange={(e) => { setStateFilter(e.target.value as ViewState); setSelectedId(null) }} className="h-10 rounded-lg border border-neutral-200 bg-white px-3 outline-none focus:border-neutral-500">
            <option value="all">Todos</option>
            {Object.entries(stateLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>

      {routes.isPending ? <div className="rounded-2xl border border-neutral-200 bg-white p-10 text-center text-sm text-neutral-500">Cargando rutas…</div> : routes.isError ? <QueryErrorState message="No se pudieron cargar las rutas." onRetry={() => routes.refetch()} /> : list.length === 0 ? <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-10 text-center text-sm text-neutral-500">No hay rutas para este filtro.</div> : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(320px,0.75fr)]">
          <section className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500"><tr><th className="px-4 py-3 font-medium" scope="col">Ruta</th><th className="px-4 py-3 font-medium" scope="col">Centro</th><th className="px-4 py-3 font-medium" scope="col">Programada</th><th className="px-4 py-3 font-medium" scope="col">Carga</th><th className="px-4 py-3 font-medium" scope="col">Estado</th></tr></thead>
                <tbody className="divide-y divide-neutral-100">
                  {list.map((route) => (
                    <tr key={route.id} onClick={() => setSelectedId(route.id)} className={`list-enter cursor-pointer hover:bg-neutral-50 ${selectedRoute?.id === route.id ? 'bg-neutral-50' : ''}`}>
                      <td className="px-4 py-4"><p className="font-medium text-neutral-900">Ruta #{route.id}</p><p className="mt-1 text-xs text-neutral-500">Coord. {route.generatorCoordinatorId.slice(0, 8)}</p></td>
                      <td className="px-4 py-4 text-neutral-600">Centro #{route.distributionCenterId}</td>
                      <td className="px-4 py-4 text-neutral-600">{formatDate(route.scheduledDate)}</td>
                      <td className="px-4 py-4 text-neutral-600">{route.ordersOrdered?.length ?? 0} pedidos</td>
                      <td className="px-4 py-4">{route.status ? <StatusBadge state={route.status} /> : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <aside className="rounded-2xl border border-neutral-200 bg-white p-5">
            {selectedRoute ? (
              <>
                <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-medium uppercase tracking-wide text-neutral-400">Detalle</p><h2 className="mt-1 text-xl font-bold text-neutral-900">Ruta #{selectedRoute.id}</h2></div>{selectedRoute.status ? <StatusBadge state={selectedRoute.status} /> : <span>—</span>}</div>
                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-neutral-50 p-3"><CalendarDays className="h-4 w-4 text-neutral-500" /><p className="mt-2 text-xs text-neutral-500">Programada</p><p className="mt-1 text-sm font-medium">{formatDate(selectedRoute.scheduledDate)}</p></div>
                  <div className="rounded-xl bg-neutral-50 p-3"><User className="h-4 w-4 text-neutral-500" /><p className="mt-2 text-xs text-neutral-500">Repartidor</p><p className="mt-1 text-sm font-medium break-all">{selectedRoute.deliveryPersonId || 'Sin asignar'}</p></div>
                  <div className="rounded-xl bg-neutral-50 p-3"><MapPinned className="h-4 w-4 text-neutral-500" /><p className="mt-2 text-xs text-neutral-500">Centro</p><p className="mt-1 text-sm font-medium">#{selectedRoute.distributionCenterId}</p></div>
                  <div className="rounded-xl bg-neutral-50 p-3"><Package className="h-4 w-4 text-neutral-500" /><p className="mt-2 text-xs text-neutral-500">Pedidos</p><p className="mt-1 text-sm font-medium">{selectedRoute.ordersOrdered?.length ?? 0}</p></div>
                </div>

                <h3 className="mt-6 text-sm font-semibold text-neutral-900">Criterio y parámetros</h3>
                {selectedRoute.balanceCriterion ? (
                  <div className="mt-2 space-y-2 text-sm">
                    <p className="font-medium text-neutral-800">{selectedRoute.balanceCriterion.name}</p>
                    {selectedRoute.balanceCriterion.parameters.map((param) => (
                      <div key={param.id} className="flex items-start justify-between gap-3 border-b border-neutral-100 pb-2 text-neutral-600"><span>{param.name} ({param.metric})</span><span className="text-right font-medium text-neutral-800">{param.operator} {param.appliedValue}{param.targetDeliveryType ? ` · ${param.targetDeliveryType}` : ''}</span></div>
                    ))}
                  </div>
                ) : <p className="mt-2 text-sm text-neutral-500">Criterio #{selectedRoute.balanceCriterionId}</p>}

                <h3 className="mt-6 text-sm font-semibold text-neutral-900">Itinerario (pedidos en orden)</h3>
                <div className="mt-2 space-y-2">
                  {(selectedRoute.ordersOrdered ?? []).length === 0 ? <p className="text-sm text-neutral-500">Sin pedidos en la ruta.</p> : selectedRoute.ordersOrdered.map((order, index) => (
                    <div key={order.id} className="rounded-lg border border-neutral-200 p-3 text-sm">
                      <p className="font-medium text-neutral-900">{index + 1}. #{order.id} · {order.description}</p>
                      <p className="mt-1 text-neutral-500">{order.stopAddress} · {order.deliveryType} · {order.priority} · {order.weightKg} kg</p>
                    </div>
                  ))}
                </div>

                <h3 className="mt-6 text-sm font-semibold text-neutral-900">Mapa y recorrido</h3>
                {routeMap.isPending ? (
                  <p className="mt-2 text-sm text-neutral-500">Cargando mapa de la ruta…</p>
                ) : routeMap.isError ? (
                  <div className="mt-2">
                    <p className="text-sm text-neutral-500">Mapa no disponible (pendiente de datos/endpoint backend o sin geometría).</p>
                    <button type="button" onClick={() => routeMap.refetch()} className="mt-2 rounded-lg border border-neutral-200 px-3 py-1.5 text-sm hover:bg-neutral-50">Reintentar mapa</button>
                  </div>
                ) : routeMap.data && routeMap.data.stops.length > 0 ? (
                  <div className="mt-2"><RouteMap data={routeMap.data} /></div>
                ) : routeMap.data ? (
                  <p className="mt-2 text-sm text-neutral-500">Esta ruta todavía no tiene paradas.</p>
                ) : null}

                {user?.role === 'OperationsSupervisor' && selectedRoute.status === 'PendingApproval' && (
                  <div className="mt-6 border-t border-neutral-200 pt-5">
                    <h3 className="text-sm font-semibold text-neutral-900">Revisión de la ruta</h3>
                    <label htmlFor="route-review-observation" className="mt-3 block text-sm font-medium text-neutral-700">Observación
                      <textarea id="route-review-observation" value={reviewObservation} onChange={(e) => setReviewObservation(e.target.value)} placeholder="Observaciones para la revisión o el rechazo" aria-invalid={Boolean(reviewError)} aria-describedby={reviewError ? 'route-review-error' : undefined} className="mt-1.5 min-h-24 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm font-normal outline-none focus:border-neutral-500" />
                    </label>
                    <label className="mt-3 block text-sm text-neutral-700">Criterio para re-confección (opcional al rechazar)
                      <select value={reconfigCriterionId} onChange={(e) => setReconfigCriterionId(e.target.value ? Number(e.target.value) : '')} className="mt-1.5 h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-neutral-500">
                        <option value="">Ninguno</option>
                        {(criteria.data ?? []).map((criterion) => <option key={criterion.id} value={criterion.id}>{criterion.name}</option>)}
                      </select>
                    </label>
                    {reviewError && <p id="route-review-error" role="alert" className="mt-2 text-sm text-rose-600">{reviewError}</p>}
                    <div className="mt-3 flex gap-2">
                      <button type="button" disabled={addReview.isPending} onClick={() => submitReview('Approved')} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"><CheckCircle2 className="h-4 w-4" /> Aprobar</button>
                      <button type="button" disabled={addReview.isPending} onClick={() => submitReview('Rejected')} className="rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">Rechazar</button>
                    </div>
                  </div>
                )}
              </>
            ) : <div className="flex min-h-60 flex-col items-center justify-center text-center text-sm text-neutral-500"><Gauge className="h-8 w-8 text-neutral-300" /><p className="mt-3">Selecciona una ruta para ver su detalle.</p></div>}
          </aside>
        </div>
      )}
    </div>
  )
}
