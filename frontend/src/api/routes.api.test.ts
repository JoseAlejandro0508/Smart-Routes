import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { routesApi } from './routes.api'
import { tokenStore } from './http'
import { resetTestDb, testDb } from '../test/handlers/data'
import { TEST_ACCESS_TOKEN, TEST_REFRESH_TOKEN } from '../test/handlers/shared'
import { server } from '../test/server'

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

beforeEach(() => {
  resetTestDb()
  tokenStore.set(TEST_ACCESS_TOKEN, TEST_REFRESH_TOKEN)
})

afterEach(() => {
  server.resetHandlers()
  tokenStore.clear()
})

describe('routesApi', () => {
  it('envía filtros de estado, centro, repartidor, fecha y criterio', async () => {
    const result = await routesApi.list({
      status: 'PendingApproval',
      distributionCenterId: 1,
      deliveryPersonId: '22222222-2222-2222-2222-222222222222',
      scheduleBefore: '2026-12-03T00:00:00Z',
      balanceCriterionId: 1,
    })

    expect(result.map((route) => route.id)).toEqual([201])
  })

  it('genera una ruta con un formulario válido', async () => {
    const result = await routesApi.generate({
      scheduledDate: '2026-12-03T08:00:00Z',
      deliveryPersonId: '22222222-2222-2222-2222-222222222222',
      distributionCenterId: 1,
      balanceCriterionId: 1,
    })

    expect(result.routeId).toBe(203)
    expect(testDb.routes[0]).toMatchObject({ id: 203, distributionCenterId: 1 })
  })

  it('devuelve un error 400 si faltan campos al generar una ruta', async () => {
    await expect(routesApi.generate({
      scheduledDate: '',
      deliveryPersonId: '',
      distributionCenterId: 0,
      balanceCriterionId: 0,
    })).rejects.toMatchObject({ response: { status: 400 } })
  })

  it('envía el criterio de reconfección con el nombre del contrato backend', async () => {
    let receivedPayload: unknown
    server.use(
      http.post('/api/routes/add-review', async ({ request }) => {
        receivedPayload = await request.json()
        return new HttpResponse(null, { status: 204 })
      }),
    )

    await routesApi.addReview({
      routeId: 201,
      decision: 'Rejected',
      observations: 'Ajustar la carga',
      balanceCritertiaId: 2,
    })

    expect(receivedPayload).toEqual({
      routeId: 201,
      decision: 'Rejected',
      observations: 'Ajustar la carga',
      balanceCritertiaId: 2,
    })
  })

  it('devuelve un mapa sin paradas cuando la ruta está vacía', async () => {
    testDb.routes[0].ordersOrdered = []

    const result = await routesApi.getMap(201)

    expect(result.stops).toEqual([])
  })

  it('devuelve trazado estimado cuando hay coordenadas de paradas', async () => {
    const result = await routesApi.getMap(201)

    expect(result.stops.length).toBeGreaterThan(0)
    expect(result.path?.source).toBe('estimated')
    expect(result.path?.latLngs.length).toBeGreaterThan(2)
  })

  it('conserva coordenadas ausentes para que la vista use el centro por defecto', async () => {
    testDb.centers[0].latitude = null
    testDb.centers[0].longitude = null
    testDb.stops.forEach((stop) => {
      stop.latitude = null
      stop.longitude = null
    })

    const result = await routesApi.getMap(201)

    expect(result.center).toMatchObject({ latitude: null, longitude: null })
    expect(result.stops.every((stop) => stop.latitude == null && stop.longitude == null)).toBe(true)
  })
})