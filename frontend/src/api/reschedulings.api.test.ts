import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { reschedulingsApi } from './reschedulings.api'
import { tokenStore } from './http'
import { TEST_ACCESS_TOKEN, TEST_REFRESH_TOKEN } from '../test/handlers/shared'
import { server } from '../test/server'

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

beforeEach(() => tokenStore.set(TEST_ACCESS_TOKEN, TEST_REFRESH_TOKEN))

afterEach(() => {
  server.resetHandlers()
  tokenStore.clear()
})

describe('reschedulingsApi', () => {
  it('acepta una lista vacía de solicitudes', async () => {
    server.use(http.get('/api/reschedulings', () => HttpResponse.json([])))

    await expect(reschedulingsApi.list()).resolves.toEqual([])
  })

  it('crea una solicitud con la ruta, pedido, motivo y coordinador resolutor', async () => {
    let payload: unknown
    server.use(
      http.post('/api/reschedulings', async ({ request }) => {
        payload = await request.json()
        return HttpResponse.json({
          id: 8,
          routeId: 21,
          orderId: 31,
          orderDescription: 'Pedido de prueba',
          reason: 'Destinatario ausente',
          requestDate: '2026-12-02T10:00:00Z',
          status: 'Pending',
          resolverCoordinatorId: 'coordinator-1',
          resolverCoordinatorName: 'Ana',
        }, { status: 201 })
      }),
    )

    const result = await reschedulingsApi.create({
      routeId: 21,
      orderId: 31,
      reason: 'Destinatario ausente',
      resolverCoordinatorId: 'coordinator-1',
    })

    expect(payload).toEqual({
      routeId: 21,
      orderId: 31,
      reason: 'Destinatario ausente',
      resolverCoordinatorId: 'coordinator-1',
    })
    expect(result.id).toBe(8)
  })

  it.each(['Reassigned', 'Rescheduled', 'ReturnedToWarehouse'] as const)(
    'envía la resolución %s al endpoint',
    async (manualResult) => {
      let payload: unknown
      server.use(
        http.post('/api/reschedulings/8/resolve', async ({ request }) => {
          payload = await request.json()
          return HttpResponse.json({
            id: 8,
            routeId: 21,
            orderId: 31,
            orderDescription: 'Pedido de prueba',
            reason: 'Destinatario ausente',
            requestDate: '2026-12-02T10:00:00Z',
            status: 'Resolved',
            manualResult,
            resolverCoordinatorId: 'coordinator-1',
            resolverCoordinatorName: 'Ana',
          })
        }),
      )

      const result = await reschedulingsApi.resolve(8, manualResult)

      expect(payload).toEqual({ manualResult })
      expect(result.manualResult).toBe(manualResult)
    },
  )
})