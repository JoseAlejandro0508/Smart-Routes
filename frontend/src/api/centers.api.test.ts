import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { centersApi } from './centers.api'
import { tokenStore } from './http'
import { TEST_ACCESS_TOKEN } from '../test/handlers/shared'
import { server } from '../test/server'

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

beforeEach(() => tokenStore.set(TEST_ACCESS_TOKEN))

afterEach(() => {
  server.resetHandlers()
  tokenStore.clear()
})

describe('centersApi', () => {
  it('lista zonas desde el endpoint de catálogo', async () => {
    await expect(centersApi.listZones()).resolves.toEqual([
      { id: 1, name: 'Centro' },
      { id: 2, name: 'Vedado' },
      { id: 3, name: 'Plaza' },
    ])
  })

  it('lista los centros del usuario desde el endpoint con filtro y adapta las zonas cubiertas', async () => {
    server.use(
      http.get('/api/distribution-center/get-by-filter', () =>
        HttpResponse.json([
          { id: 2, name: 'Centro Este', logisticsProgram: null, latitude: 23.12, longitude: -82.33, coveredZones: [4, 6], authorizedCoordinators: ['pedro'] },
          { id: 3, name: null, logisticsProgram: 'Residencial', latitude: null, longitude: null, coveredZones: null },
        ]),
      ),
    )

    await expect(centersApi.listMine()).resolves.toEqual([
      { id: 2, name: 'Centro Este', logisticsProgram: '', latitude: 23.12, longitude: -82.33, coveredZoneIds: [4, 6] },
      { id: 3, name: '', logisticsProgram: 'Residencial', latitude: null, longitude: null, coveredZoneIds: [] },
    ])
  })

  it('envía create/update/delete de centros al endpoint correspondiente', async () => {
    const calls: string[] = []
    server.use(
      http.post('/api/admin/distribution-center/create-distribution-center', () => {
        calls.push('POST /create-distribution-center')
        return HttpResponse.json(9)
      }),
      http.post('/api/admin/distribution-center/add-covered-zone', async ({ request }) => {
        const body = (await request.json()) as { distributionCenterId: number; zoneIds: number[] }
        calls.push(`POST /add-covered-zone ${body.distributionCenterId} [${body.zoneIds}]`)
        return new HttpResponse(null, { status: 204 })
      }),
      http.put('/api/admin/distribution-center/:id', ({ params }) => {
        calls.push(`PUT /distribution-center/${params.id}`)
        return new HttpResponse(null, { status: 204 })
      }),
      http.delete('/api/admin/distribution-center/:id', ({ params }) => {
        calls.push(`DELETE /distribution-center/${params.id}`)
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const payload = { name: 'Centro Norte', logisticsProgram: 'Urbano', coveredZoneIds: [] }

    const createdId = await centersApi.create(payload)
    await centersApi.addCoveredZones(createdId, [1, 2])
    await centersApi.update(4, payload)
    await centersApi.remove(4)

    expect(createdId).toBe(9)
    expect(calls).toEqual([
      'POST /create-distribution-center',
      'POST /add-covered-zone 9 [1,2]',
      'PUT /distribution-center/4',
      'DELETE /distribution-center/4',
    ])
  })

  it('envía create/update/delete de zonas al endpoint correspondiente', async () => {
    const calls: string[] = []
    server.use(
      http.post('/api/admin/zones/create-zone', () => {
        calls.push('POST /create-zone')
        return new HttpResponse(null, { status: 204 })
      }),
      http.put('/api/admin/zones/:id', ({ params }) => {
        calls.push(`PUT /zones/${params.id}`)
        return new HttpResponse(null, { status: 204 })
      }),
      http.delete('/api/admin/zones/:id', ({ params }) => {
        calls.push(`DELETE /zones/${params.id}`)
        return new HttpResponse(null, { status: 204 })
      }),
    )

    await centersApi.createZone({ name: 'Marianao' })
    await centersApi.updateZone(2, { name: 'Vedado Nuevo' })
    await centersApi.removeZone(2)

    expect(calls).toEqual(['POST /create-zone', 'PUT /zones/2', 'DELETE /zones/2'])
  })
})