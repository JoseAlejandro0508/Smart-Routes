import { http, HttpResponse } from 'msw'
import { testDb } from './data'
import { isAuthorized, unauthorized } from './shared'

/** Handlers de catálogos usados por las pantallas bajo prueba. */
export const catalogHandlers = [
  http.get('/api/admin/zones/get-all', ({ request }) => {
    if (!isAuthorized(request)) return unauthorized()
    return HttpResponse.json(testDb.zones)
  }),

  http.get('/api/admin/distribution-center/get-all', ({ request }) => {
    if (!isAuthorized(request)) return unauthorized()
    return HttpResponse.json(testDb.centers)
  }),

  http.get('/api/distribution-center/get-by-filter', ({ request }) => {
    if (!isAuthorized(request)) return unauthorized()
    return HttpResponse.json(testDb.centers.map(({ coveredZoneIds, ...center }) => ({ ...center, coveredZones: coveredZoneIds })))
  }),

  http.post('/api/admin/distribution-center/create-distribution-center', async ({ request }) => {
    if (!isAuthorized(request)) return unauthorized()
    const body = (await request.json()) as { name: string; logisticsProgram: string }
    const id = Math.max(0, ...testDb.centers.map((center) => center.id)) + 1
    testDb.centers.push({ id, name: body.name, logisticsProgram: body.logisticsProgram, coveredZoneIds: [] })
    return HttpResponse.json(id)
  }),

  http.post('/api/admin/distribution-center/add-covered-zone', async ({ request }) => {
    if (!isAuthorized(request)) return unauthorized()
    const body = (await request.json()) as { distributionCenterId: number; zoneIds: number[] }
    testDb.centers.find((center) => center.id === body.distributionCenterId)?.coveredZoneIds.push(...body.zoneIds)
    return new HttpResponse(null, { status: 204 })
  }),

  http.get('/api/balance-criteria/get-all', ({ request }) => {
    if (!isAuthorized(request)) return unauthorized()
    return HttpResponse.json(testDb.criteria)
  }),

  http.get('/api/admin/manage-roles/delivery-persons', ({ request }) => {
    if (!isAuthorized(request)) return unauthorized()
    return HttpResponse.json(testDb.deliveryPersons)
  }),
]
