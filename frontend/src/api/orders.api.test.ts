// @vitest-environment node
import { AxiosError } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { http } from './http'
import { ordersApi } from './orders.api'
import type { Order } from './orders.api'

const order: Order = {
  id: 1,
  description: 'Paquete de prueba',
  deliveryType: 'Parcel',
  priority: 'Medium',
  weightKg: 4.5,
  entryDate: '2026-11-01',
  deadlineAt: '2026-11-02T10:00:00Z',
  status: 'Pending',
  distributionCenterId: 1,
  stopId: 1,
  centerName: 'Centro Habana',
  zoneName: 'Centro',
  address: 'Calle 23 #456',
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('ordersApi.list', () => {
  it('construye OrdersPage desde array + cabeceras de paginación', async () => {
    const get = vi
      .spyOn(http, 'get')
      .mockResolvedValue({
        data: [order],
        headers: {
          'x-total-count': '42',
          'x-page-number': '2',
          'x-page-size': '10',
        },
      } as never)

    const result = await ordersApi.list({ pageNumber: 2, pageSize: 10 })

    expect(get).toHaveBeenCalledWith('/orders', {
      params: { pageNumber: 2, pageSize: 10 },
    })
    expect(result.items).toEqual([order])
    expect(result.totalCount).toBe(42)
    expect(result.pageNumber).toBe(2)
    expect(result.pageSize).toBe(10)
  })

  it('usa valores por defecto cuando faltan cabeceras de paginación', async () => {
    const get = vi
      .spyOn(http, 'get')
      .mockResolvedValue({ data: [order], headers: {} } as never)

    const result = await ordersApi.list()

    expect(get).toHaveBeenCalledWith('/orders', { params: {} })
    expect(result.items).toEqual([order])
    expect(result.totalCount).toBe(1) // data.length cuando no hay cabecera
    expect(result.pageNumber).toBe(1)
    expect(result.pageSize).toBe(20)
  })
})

describe('ordersApi.create', () => {
  const payload = {
    description: 'Paquete duplicado',
    deliveryType: 'Parcel' as const,
    priority: 'Medium' as const,
    weightKg: 4.5,
    entryDate: '2026-11-01',
    deadlineAt: '2026-11-02T10:00:00Z',
    distributionCenterId: 1,
    stopId: 1,
  }

  it('lanza error 409 al crear pedido duplicado', async () => {
    const post = vi
      .spyOn(http, 'post')
      .mockRejectedValue(
        new AxiosError('Conflict', 'ERR_BAD_REQUEST', undefined as any, undefined, {
          status: 409,
          statusText: 'Conflict',
          headers: {},
          config: {} as any,
          data: { title: 'Conflict', detail: 'Pedido duplicado' },
        })
      )

    await expect(ordersApi.create(payload)).rejects.toMatchObject({
      response: { status: 409 },
    })

    expect(post).toHaveBeenCalledWith('/orders', payload)
  })
})
