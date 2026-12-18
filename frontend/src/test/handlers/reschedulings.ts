import { http, HttpResponse } from 'msw'
import type { ReschedulingRequest } from '../../api/reschedulings.api'
import { isAuthorized, unauthorized } from './shared'

/** Solicitudes de prueba: una pendiente, una en gestión y una resuelta. */
export const testReschedulings: ReschedulingRequest[] = [
  {
    id: 1,
    routeId: 201,
    orderId: 1001,
    orderDescription: 'Paquete de repuestos',
    reason: 'Cliente ausente',
    requestDate: '2026-11-01T10:00:00Z',
    status: 'Pending',
    resolverCoordinatorId: 'coordinator-1',
    resolverCoordinatorName: 'Ana Demo',
  },
  {
    id: 2,
    routeId: 201,
    orderId: 1003,
    orderDescription: 'Productos refrigerados',
    reason: 'Dirección incorrecta',
    requestDate: '2026-11-01T11:30:00Z',
    status: 'InProgress',
    resolverCoordinatorId: 'coordinator-1',
    resolverCoordinatorName: 'Ana Demo',
  },
  {
    id: 3,
    routeId: 202,
    orderId: 1002,
    orderDescription: 'Documentos de contrato',
    reason: 'Reprogramado por el cliente',
    requestDate: '2026-10-31T09:15:00Z',
    status: 'Resolved',
    manualResult: 'Rescheduled',
    resolverCoordinatorId: 'coordinator-1',
    resolverCoordinatorName: 'Ana Demo',
  },
]

/** Handlers de reprogramaciones fieles al contrato de `docs/endpoints.md`. */
export const reschedulingsHandlers = [
  http.get('/api/reschedulings', ({ request }) => {
    if (!isAuthorized(request)) return unauthorized()
    return HttpResponse.json(testReschedulings)
  }),
]
