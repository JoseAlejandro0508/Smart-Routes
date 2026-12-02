// @vitest-environment node
import { AxiosError } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { http } from './http'
import { stopsApi } from './stops.api'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('stopsApi', () => {
  it('lista las paradas y reenvía el filtro de zona', async () => {
    const get = vi.spyOn(http, 'get').mockResolvedValue({ data: [] } as never)

    await stopsApi.list(2)

    expect(get).toHaveBeenCalledWith('/stops', { params: { zoneId: 2 } })
  })

  it('crea la parada en el endpoint del backend', async () => {
    const post = vi.spyOn(http, 'post').mockResolvedValue({ data: {} } as never)
    const payload = { address: 'Calle 1', zoneId: 2 }

    await stopsApi.create(payload)

    expect(post).toHaveBeenCalledWith('/stops/create-stop', payload)
  })

  it('actualiza y elimina por identificador', async () => {
    const put = vi.spyOn(http, 'put').mockResolvedValue({ data: {} } as never)
    const remove = vi.spyOn(http, 'delete').mockResolvedValue({ data: undefined } as never)

    await stopsApi.update(7, { address: 'Calle 2', zoneId: 1 })
    await stopsApi.remove(7)

    expect(put).toHaveBeenCalledWith('/stops/7', { address: 'Calle 2', zoneId: 1 })
    expect(remove).toHaveBeenCalledWith('/stops/7')
  })

  it('lanza error 400 al crear direccion duplicada en misma zona', async () => {
    const post = vi
      .spyOn(http, 'post')
      .mockRejectedValue(
        new AxiosError('Bad Request', 'ERR_BAD_REQUEST', undefined as any, undefined, {
          status: 400,
          statusText: 'Bad Request',
          headers: {},
          config: {} as any,
          data: { title: 'Bad Request', detail: 'Direccion duplicada' },
        })
      )

    await expect(stopsApi.create({ address: 'Calle 1', zoneId: 2 })).rejects.toMatchObject({
      response: { status: 400 },
    })

    expect(post).toHaveBeenCalledWith('/stops/create-stop', { address: 'Calle 1', zoneId: 2 })
  })

  it('lanza error 404 cuando la zona no existe', async () => {
    vi.spyOn(http, 'post').mockRejectedValue(
      new AxiosError('Not Found', 'ERR_BAD_REQUEST', undefined as any, undefined, {
        status: 404,
        statusText: 'Not Found',
        headers: {},
        config: {} as any,
        data: { title: 'Not Found', detail: 'Zona inexistente' },
      })
    )

    await expect(stopsApi.create({ address: 'Calle 1', zoneId: 999 })).rejects.toMatchObject({
      response: { status: 404 },
    })
  })
})
