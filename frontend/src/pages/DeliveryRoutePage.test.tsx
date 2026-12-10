import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { tokenStore } from '../api/http'
import { TEST_ACCESS_TOKEN } from '../test/handlers/shared'
import { server } from '../test/server'
import { DeliveryRoutePage } from './DeliveryRoutePage'

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

beforeEach(() => {
  tokenStore.set(TEST_ACCESS_TOKEN)
  server.use(
    http.get('/api/delivery/routes', () => HttpResponse.json([{
      routeId: 7,
      scheduledDate: '2026-12-02',
      centerName: 'Centro Habana',
      stops: [{
        orderId: 42,
        description: 'Pedido de prueba',
        address: 'Calle 23 #456',
        zoneName: 'Centro',
        priority: 'Medium',
        result: 'Pending',
      }],
    }])),
  )
})

afterEach(() => {
  server.resetHandlers()
  tokenStore.clear()
})

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <DeliveryRoutePage />
    </QueryClientProvider>,
  )
}

describe('DeliveryRoutePage', () => {
  it('mantiene el foco en el diálogo de incidencia y lo restaura al cerrarlo con Escape', async () => {
    const user = userEvent.setup()
    renderPage()

    const trigger = await screen.findByRole('button', { name: 'Registrar incidencia' })
    await user.click(trigger)

    const dialog = await screen.findByRole('dialog', { name: 'Registrar incidencia' })
    const observations = screen.getByRole('textbox', { name: 'Motivo de la entrega fallida' })
    expect(observations).toHaveFocus()

    await user.tab({ shift: true })
    expect(screen.getByRole('button', { name: 'Guardar incidencia' })).toHaveFocus()
    await user.keyboard('{Escape}')

    expect(dialog).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('reporta la disponibilidad del repartidor al almacén operativo', async () => {
    const user = userEvent.setup()
    const reported: unknown[] = []
    server.use(
      http.post('/api/delivery/availability', async ({ request }) => {
        reported.push(await request.json())
        return new HttpResponse(null, { status: 200 })
      }),
    )
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Disponible' }))

    // The button flips only after the backend accepted the change.
    expect(await screen.findByRole('button', { name: 'No disponible' })).toBeInTheDocument()
    expect(reported).toEqual([{ isAvailable: false }])
  })
})