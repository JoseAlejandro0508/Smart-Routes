import { http, HttpResponse } from 'msw'
import type { DeliveryCenterReport } from '../../api/deliveries.api'
import { isAuthorized, unauthorized } from './shared'

/** Reporte de prueba por centro: uno con buena tasa de éxito y otro perfecto. */
export const testCenterReports: DeliveryCenterReport[] = [
  {
    distributionCenterId: 1,
    centerName: 'Centro Habana',
    approvedRoutes: 2,
    totalStops: 10,
    successfulDeliveries: 6,
    failedDeliveries: 1,
    pendingDeliveries: 3,
  },
  {
    distributionCenterId: 2,
    centerName: 'Vedado',
    approvedRoutes: 1,
    totalStops: 4,
    successfulDeliveries: 4,
    failedDeliveries: 0,
    pendingDeliveries: 0,
  },
]

/** Handlers de entregas fieles al contrato de `docs/endpoints.md`. */
export const deliveriesHandlers = [
  http.get('/api/delivery/reports/by-center', ({ request }) => {
    if (!isAuthorized(request)) return unauthorized()
    return HttpResponse.json(testCenterReports)
  }),
  http.get('/api/delivery/routes', ({ request }) => {
    if (!isAuthorized(request)) return unauthorized()
    return HttpResponse.json([])
  }),
]
