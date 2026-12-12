import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, CircleAlert, MapPin, PackageCheck, Truck } from 'lucide-react'
import { deliveriesApi, type AssignedStop, type DeliveryResult } from '../api/deliveries.api'
import { getApiErrorMessage } from '../api/http'
import { QueryErrorState } from '../components/ui/QueryErrorState'

const RESULT_KEYS: Record<DeliveryResult, string> = {
  Pending: 'delivery.results.Pending',
  Successful: 'delivery.results.Successful',
  Failed: 'delivery.results.Failed',
}
const PRIORITY_KEYS = {
  Low: 'delivery.priorities.Low',
  Medium: 'delivery.priorities.Medium',
  Urgent: 'delivery.priorities.Urgent',
} as const

function ResultBadge({ result }: { result: DeliveryResult }) {
  const { t } = useTranslation()
  const tone = result === 'Successful' ? 'bg-emerald-50 text-emerald-700' : result === 'Failed' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${tone}`}>{t(RESULT_KEYS[result])}</span>
}

/** Vista de entregas: operación del repartidor para registrar resultados de paradas. */
export function DeliveryRoutePage() {
  return <DeliveryPersonRoutesView />
}

function DeliveryPersonRoutesView() {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? 'es'
  const queryClient = useQueryClient()
  const [activeStop, setActiveStop] = useState<{ routeId: number; stop: AssignedStop } | null>(null)
  const [observations, setObservations] = useState('')
  const [error, setError] = useState('')
  const [available, setAvailable] = useState(true)
  const [availabilityError, setAvailabilityError] = useState('')
  const dialogRef = useRef<HTMLDivElement>(null)
  const observationRef = useRef<HTMLTextAreaElement>(null)
  const triggerRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!activeStop) return
    triggerRef.current = document.activeElement as HTMLElement | null
    observationRef.current?.focus()

    function handleDialogKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setActiveStop(null)
        setObservations('')
        setError('')
        triggerRef.current?.focus()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ))
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }

    document.addEventListener('keydown', handleDialogKeyDown)
    return () => {
      document.removeEventListener('keydown', handleDialogKeyDown)
      triggerRef.current?.focus()
    }
  }, [activeStop])

  const assignedRoutes = useQuery({ queryKey: ['assigned-routes'], queryFn: deliveriesApi.listAssignedRoutes })
  const recordDelivery = useMutation({
    mutationFn: ({ routeId, orderId, result }: { routeId: number; orderId: number; result: Exclude<DeliveryResult, 'Pending'> }) => deliveriesApi.record(routeId, orderId, { result, observations }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['assigned-routes'] })
      setActiveStop(null); setObservations(''); setError('')
    },
    onError: (error) => setError(getApiErrorMessage(error, t('delivery.incidentError'))),
  })

  // The availability is transient state in the operational store (issue #19); the delivery person
  // reports it from here and it is queued through the outbox.
  const reportAvailability = useMutation({
    mutationFn: (isAvailable: boolean) => deliveriesApi.reportAvailability({ isAvailable }),
    onSuccess: (_data, isAvailable) => {
      setAvailable(isAvailable)
      setAvailabilityError('')
    },
    onError: (mutationError) =>
      setAvailabilityError(getApiErrorMessage(mutationError, t('delivery.availabilityError'))),
  })

  function submitResult(routeId: number, stop: AssignedStop, result: Exclude<DeliveryResult, 'Pending'>) {
    if (result === 'Failed' && !observations.trim()) {
      setError(t('delivery.incidentRequired'))
      return
    }
    recordDelivery.mutate({ routeId, orderId: stop.orderId, result })
  }

  const stops = assignedRoutes.data?.flatMap((route) => route.stops) ?? []
  const completed = stops.filter((stop) => stop.result === 'Successful').length
  const pending = stops.filter((stop) => stop.result === 'Pending').length

  return (
    <div className="space-y-6">
      <header><p className="text-sm font-medium text-neutral-500">{t('delivery.eyebrow')}</p><h1 className="mt-1 text-2xl font-bold tracking-tight text-neutral-900">{t('delivery.title')}</h1><p className="mt-1 text-sm text-neutral-500">{t('delivery.subtitle')}</p></header>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white p-4 sm:px-5">
        <div>
          <p className="text-sm font-medium text-neutral-900">{t('delivery.availabilityTitle')}</p>
          <p className="mt-0.5 text-xs text-neutral-500">{t('delivery.availabilityHint')}</p>
          {availabilityError && <p role="alert" className="mt-1 text-xs text-rose-600">{availabilityError}</p>}
        </div>
        <button
          type="button"
          aria-pressed={available}
          disabled={reportAvailability.isPending}
          onClick={() => reportAvailability.mutate(!available)}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-50 ${available ? 'bg-emerald-600 text-white hover:bg-emerald-700' : 'border border-neutral-300 text-neutral-700 hover:bg-neutral-50'}`}
        >
          <Truck className="h-4 w-4" />
          {available ? t('delivery.available') : t('delivery.unavailable')}
        </button>
      </section>
      {assignedRoutes.isPending ? <div className="rounded-2xl border border-neutral-200 bg-white p-10 text-center text-sm text-neutral-500">{t('delivery.loading')}</div> : assignedRoutes.isError ? <QueryErrorState message={t('delivery.error')} onRetry={() => assignedRoutes.refetch()} /> : (assignedRoutes.data?.length ?? 0) === 0 ? <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-10 text-center text-sm text-neutral-500">{t('delivery.empty')}</div> : <>
        <section className="grid gap-4 sm:grid-cols-3"><div className="rounded-2xl border border-neutral-200 bg-white p-5"><Truck className="h-5 w-5 text-neutral-500" /><p className="mt-3 text-sm text-neutral-500">{t('delivery.assignedRoutes')}</p><p className="mt-1 text-3xl font-semibold">{assignedRoutes.data?.length}</p></div><div className="rounded-2xl border border-neutral-200 bg-white p-5"><PackageCheck className="h-5 w-5 text-emerald-600" /><p className="mt-3 text-sm text-neutral-500">{t('delivery.completed')}</p><p className="mt-1 text-3xl font-semibold">{completed}</p></div><div className="rounded-2xl border border-neutral-200 bg-white p-5"><CircleAlert className="h-5 w-5 text-amber-600" /><p className="mt-3 text-sm text-neutral-500">{t('delivery.pending')}</p><p className="mt-1 text-3xl font-semibold">{pending}</p></div></section>
        {assignedRoutes.data?.map((route) => <section key={route.routeId} className="rounded-2xl border border-neutral-200 bg-white"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 p-4 sm:p-5"><div><h2 className="font-semibold text-neutral-900">{t('delivery.routePrefix', { id: route.routeId })}</h2><p className="mt-1 text-sm text-neutral-500">{route.centerName} · {new Date(`${route.scheduledDate}T00:00:00`).toLocaleDateString(locale)}</p></div><span className="text-sm text-neutral-500">{t('delivery.stopsCount', { count: route.stops.length })}</span></div><div className="divide-y divide-neutral-100">{route.stops.map((stop, index) => <div key={`${route.routeId}-${stop.orderId}`} className="p-4 sm:p-5"><div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div className="flex gap-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-sm font-semibold text-neutral-600">{index + 1}</span><div><p className="font-medium text-neutral-900">{stop.description}</p><p className="mt-1 flex items-center gap-1 text-sm text-neutral-500"><MapPin className="h-4 w-4" />{stop.address} · {stop.zoneName}</p><p className="mt-2 text-xs text-neutral-500">{t('delivery.priority', { priority: t(PRIORITY_KEYS[stop.priority]) })}</p></div></div><ResultBadge result={stop.result} /></div>{stop.observations && <p className="mt-3 rounded-lg bg-neutral-50 px-3 py-2 text-sm text-neutral-600">{stop.observations}</p>}{stop.result === 'Pending' && <div className="mt-4 flex flex-col gap-2 sm:flex-row"><button type="button" onClick={() => submitResult(route.routeId, stop, 'Successful')} disabled={recordDelivery.isPending} className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"><CheckCircle2 className="h-4 w-4" /> {t('delivery.completedButton')}</button><button type="button" onClick={() => { setActiveStop({ routeId: route.routeId, stop }); setError('') }} className="rounded-lg border border-rose-200 px-3 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-50">{t('delivery.incidentButton')}</button></div>}</div>)}</div></section>)}
      </>}
      {activeStop && <div className="fixed inset-0 z-50 flex animate-modal-backdrop items-center justify-center bg-neutral-950/40 p-4"><div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="delivery-issue-title" aria-describedby="delivery-issue-description" className="w-full max-w-md animate-modal-panel rounded-2xl bg-white p-5 shadow-xl"><h2 id="delivery-issue-title" className="text-lg font-semibold text-neutral-900">{t('delivery.incidentTitle')}</h2><p id="delivery-issue-description" className="mt-1 text-sm text-neutral-500">{activeStop.stop.description}</p><label htmlFor="delivery-issue-observations" className="sr-only">{t('delivery.incidentReasonLabel')}</label><textarea ref={observationRef} id="delivery-issue-observations" value={observations} onChange={(event) => setObservations(event.target.value)} placeholder={t('delivery.incidentPlaceholder')} aria-describedby={error ? 'delivery-issue-error' : undefined} aria-invalid={Boolean(error)} className="mt-4 min-h-28 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-500" />{error && <p id="delivery-issue-error" role="alert" className="mt-2 text-sm text-rose-600">{error}</p>}<div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" onClick={() => { setActiveStop(null); setObservations(''); setError('') }} className="rounded-lg px-3 py-2 text-sm text-neutral-600 hover:bg-neutral-100">{t('delivery.cancel')}</button><button type="button" disabled={recordDelivery.isPending} onClick={() => submitResult(activeStop.routeId, activeStop.stop, 'Failed')} className="rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50">{t('delivery.saveIncident')}</button></div></div></div>}
    </div>
  )
}
