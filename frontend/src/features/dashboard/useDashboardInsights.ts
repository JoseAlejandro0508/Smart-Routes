// src/features/dashboard/useDashboardInsights.ts
// Consultas del inicio. Cada widget pide SOLO datos que el backend ya expone y
// comparte la queryKey con los demás widgets, así que React Query deduplica las
// peticiones (p. ej. las alertas reutilizan las reprogramaciones y las entregas).
import { useQuery } from '@tanstack/react-query'
import type { UserRole } from '../../api/auth.api'
import { deliveriesApi } from '../../api/deliveries.api'
import { ordersApi, type DeliveryType, type OrderStatus } from '../../api/orders.api'
import { reportsApi, type ReportId } from '../../api/reports.api'
import { reschedulingsApi } from '../../api/reschedulings.api'
import { routesApi, type RouteStatus } from '../../api/routes.api'

const ORDER_STATUSES: OrderStatus[] = ['Pending', 'InRoute', 'Delivered', 'Returned']
const DELIVERY_TYPES: DeliveryType[] = ['Parcel', 'Documents', 'Perishable']
const ROUTE_STATUSES: RouteStatus[] = ['PendingApproval', 'Approved', 'Rejected', 'InModification']

/** Clave de día en hora local (YYYY-MM-DD) para agrupar por fecha sin desfases de UTC. */
function localDayKey(value: Date) {
  const month = String(value.getMonth() + 1).padStart(2, '0')
  const day = String(value.getDate()).padStart(2, '0')
  return `${value.getFullYear()}-${month}-${day}`
}

/**
 * Conteo de pedidos por estado. Solo se habilita para el coordinador porque
 * `GET /orders` está restringido a ese rol en el backend.
 */
export function useOrdersByStatus(enabled: boolean) {
  return useQuery({
    queryKey: ['dashboard', 'orders-by-status'],
    enabled,
    queryFn: async () => {
      const pages = await Promise.all(
        ORDER_STATUSES.map((status) => ordersApi.list({ status, pageSize: 1 })),
      )
      return Object.fromEntries(
        ORDER_STATUSES.map((status, index) => [status, pages[index].totalCount]),
      ) as Record<OrderStatus, number>
    },
  })
}

/** Pedidos urgentes que siguen pendientes (sin ruta asignada todavía). */
export function useUrgentPendingOrders(enabled: boolean) {
  return useQuery({
    queryKey: ['dashboard', 'urgent-pending-orders'],
    enabled,
    queryFn: () => ordersApi.list({ priority: 'Urgent', status: 'Pending', pageSize: 5 }),
  })
}

/** Reparto de pedidos por tipo de entrega (solo coordinador). */
export function useDeliveryTypes(enabled: boolean) {
  return useQuery({
    queryKey: ['dashboard', 'delivery-types'],
    enabled,
    queryFn: async () => {
      const pages = await Promise.all(
        DELIVERY_TYPES.map((deliveryType) => ordersApi.list({ deliveryType, pageSize: 1 })),
      )
      return Object.fromEntries(
        DELIVERY_TYPES.map((type, index) => [type, pages[index].totalCount]),
      ) as Record<DeliveryType, number>
    },
  })
}

/** Pedidos pendientes con la fecha límite más próxima (top 5, solo coordinador). */
export function usePendingDeadlines(enabled: boolean) {
  return useQuery({
    queryKey: ['dashboard', 'pending-deadlines'],
    enabled,
    queryFn: async () => {
      const page = await ordersApi.list({ status: 'Pending', pageSize: 100 })
      const items = [...page.items]
        .sort((a, b) => new Date(a.deadlineAt).getTime() - new Date(b.deadlineAt).getTime())
        .slice(0, 5)
      return { items, totalCount: page.totalCount }
    },
  })
}

/** Lista cruda de reprogramaciones visibles para el rol. */
export function useReschedulings() {
  return useQuery({
    queryKey: ['reschedulings'],
    queryFn: () => reschedulingsApi.list(),
  })
}

/**
 * Reprogramaciones agrupadas por estado. Comparte la queryKey con la página de
 * reprogramaciones para reutilizar la caché y que resolver una solicitud
 * refresque también el inicio.
 */
export function useReschedulingSummary() {
  return useQuery({
    queryKey: ['reschedulings'],
    queryFn: () => reschedulingsApi.list(),
    select: (requests) => ({
      pending: requests.filter((request) => request.status === 'Pending').length,
      inProgress: requests.filter((request) => request.status === 'InProgress').length,
      resolved: requests.filter((request) => request.status === 'Resolved').length,
    }),
  })
}

/** Entregas por centro: administradores y supervisores ven todo, el resto según su rol. */
export function useCenterDeliveryReports() {
  return useQuery({
    queryKey: ['delivery-reports-by-center'],
    queryFn: () => deliveriesApi.getReportsByCenter(),
  })
}

/**
 * Rutas visibles para el rol: conteo por estado y actividad de los últimos 7
 * días. `status` ausente equivale a pendiente de aprobación (sin revisión).
 */
export function useRoutesOverview() {
  return useQuery({
    queryKey: ['dashboard', 'routes-overview'],
    queryFn: async () => {
      const routes = await routesApi.list()
      const byStatus = Object.fromEntries(ROUTE_STATUSES.map((status) => [status, 0])) as Record<
        RouteStatus,
        number
      >
      const perDay = new Map<string, number>()
      for (const route of routes) {
        byStatus[route.status ?? 'PendingApproval'] += 1
        const date = new Date(route.scheduledDate)
        if (Number.isNaN(date.getTime())) continue
        const key = localDayKey(date)
        perDay.set(key, (perDay.get(key) ?? 0) + 1)
      }
      const trend = Array.from({ length: 7 }, (_, index) => {
        const date = new Date()
        date.setHours(0, 0, 0, 0)
        date.setDate(date.getDate() - (6 - index))
        const key = localDayKey(date)
        return { date: key, iso: date.toISOString(), count: perDay.get(key) ?? 0 }
      })
      return { routes, byStatus, trend }
    },
  })
}

/** Ruta asignada del repartidor y, si existe, su mapa con paradas y trazo. */
export function useTodayRoute(enabled: boolean) {
  const routes = useQuery({
    queryKey: ['assigned-routes'],
    queryFn: deliveriesApi.listAssignedRoutes,
    enabled,
  })
  const routeId = routes.data?.[0]?.routeId
  const map = useQuery({
    queryKey: ['route-map', routeId],
    queryFn: () => routesApi.getMap(routeId as number),
    enabled: enabled && routeId !== undefined,
  })
  return { routes, map }
}

/** Reporte analítico habilitado solo para los roles que puede consultarlos. */
export function useReport(reportId: ReportId, enabled: boolean) {
  return useQuery({
    queryKey: ['report', reportId],
    queryFn: () => reportsApi.get(reportId),
    enabled,
  })
}

/** Evento unificado del historial reciente (rutas creadas y reprogramaciones). */
export interface ActivityEvent {
  id: string
  kind: 'route' | 'rescheduling'
  refId: number
  at: string
  status: string
}

/** Últimos 6 eventos combinando rutas y reprogramaciones, del más nuevo al más viejo. */
export function useActivityFeed() {
  const routes = useRoutesOverview()
  const reschedulings = useReschedulings()

  const events: ActivityEvent[] = [
    ...(routes.data?.routes ?? []).map((route) => ({
      id: `route-${route.id}`,
      kind: 'route' as const,
      refId: route.id,
      at: route.created,
      status: route.status ?? 'PendingApproval',
    })),
    ...(reschedulings.data ?? []).map((request) => ({
      id: `rescheduling-${request.id}`,
      kind: 'rescheduling' as const,
      refId: request.id,
      at: request.requestDate,
      status: request.status,
    })),
  ]
    .filter((event) => !Number.isNaN(new Date(event.at).getTime()))
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 6)

  return {
    events,
    isLoading: routes.isPending || reschedulings.isPending,
    isError: routes.isError && reschedulings.isError,
  }
}

/** Alerta del inicio: un contador con enlace a la sección donde se resuelve. */
export interface DashboardAlert {
  key: 'urgent' | 'reschedulings' | 'failed'
  to: string
  count: number
}

/** Cruza urgentes, reprogramaciones y entregas fallidas (compartido por alertas y campana). */
export function useDashboardAlerts(role?: UserRole) {
  const canSeeOrders = role === 'LogisticsCoordinator'
  const urgent = useUrgentPendingOrders(canSeeOrders)
  const reschedulings = useReschedulingSummary()
  const centers = useCenterDeliveryReports()

  const items: DashboardAlert[] = []

  if (urgent.data && urgent.data.totalCount > 0) {
    items.push({ key: 'urgent', to: '/pedidos', count: urgent.data.totalCount })
  }
  if (reschedulings.data) {
    const open = reschedulings.data.pending + reschedulings.data.inProgress
    if (open > 0) items.push({ key: 'reschedulings', to: '/reprogramaciones', count: open })
  }
  if (centers.data) {
    const failed = centers.data.reduce((sum, report) => sum + report.failedDeliveries, 0)
    if (failed > 0) items.push({ key: 'failed', to: '/rutas', count: failed })
  }

  const loading = (canSeeOrders && urgent.isPending) || reschedulings.isPending || centers.isPending
  const allFailed = (!canSeeOrders || urgent.isError) && reschedulings.isError && centers.isError

  return { items, loading, allFailed }
}
