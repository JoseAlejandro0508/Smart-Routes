import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { tokenStore } from '../api/http'
import { server } from '../test/server'
import { ReschedulingsPage } from './ReschedulingsPage'

const auth = vi.hoisted(() => ({
  user: { id: 'u-1', name: 'Delivery', email: 'delivery@demo.dev', role: 'DeliveryPerson' },
  isInitializing: false,
}))

vi.mock('../features/auth/AuthProvider', () => ({
  useAuth: () => auth,
}))

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

beforeEach(() => {
  Object.assign(auth.user, { id: 'u-1', role: 'DeliveryPerson' })
  tokenStore.set('test-access-token', 'test-refresh-token')
})

afterEach(() => {
  server.resetHandlers()
  tokenStore.clear()
})

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/reprogramaciones']}>
        <ReschedulingsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('ReschedulingsPage', () => {
  it('muestra el formulario de solicitar reprogramación', async () => {
    renderPage()

    await waitFor(() => expect(screen.getByText('Solicitar reprogramación')).toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Enviar solicitud' })).toBeInTheDocument()
  })

  it('valida que se requiera motivo para crear solicitud', async () => {
    server.use(
      http.get('/api/reschedulings', () => HttpResponse.json([])),
      http.get('/api/delivery/routes', () => HttpResponse.json([])),
      http.get('/api/admin/manage-roles/coordinators', () => HttpResponse.json([])),
    )
    renderPage()

    await userEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }))

    expect(screen.getByText('Selecciona ruta, pedido, coordinador y escribe el motivo.')).toBeInTheDocument()
  })

  it('muestra errores recuperables si no carga el catálogo de rutas y coordinadores', async () => {
    server.use(
      http.get('/api/delivery/routes', () => HttpResponse.json({ detail: 'Rutas no disponibles.' }, { status: 500 })),
      http.get('/api/admin/manage-roles/coordinators', () => HttpResponse.json({ detail: 'Coordinadores no disponibles.' }, { status: 500 })),
    )
    renderPage()

    expect(await screen.findByText('No se pudieron cargar tus rutas asignadas.')).toBeInTheDocument()
    expect(screen.getByText('No se pudieron cargar los coordinadores.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar solicitud' })).toBeDisabled()
  })

  it('solo ofrece resolver al coordinador asignado', async () => {
    Object.assign(auth.user, { id: 'coordinator-1', role: 'LogisticsCoordinator' })
    server.use(
      http.get('/api/reschedulings', () => HttpResponse.json([{
        id: 7,
        routeId: 21,
        orderId: 31,
        orderDescription: 'Pedido de prueba',
        reason: 'No se encontró al destinatario',
        requestDate: '2026-12-01T10:00:00Z',
        status: 'Pending',
        resolverCoordinatorId: 'coordinator-2',
        resolverCoordinatorName: 'Ana Coordinadora',
      }])),
    )

    renderPage()

    expect(await screen.findByText(/Coordinador asignado: Ana Coordinadora/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Reasignar/ })).not.toBeInTheDocument()
  })

  it('muestra el error si falla la resolución de una solicitud asignada', async () => {
    Object.assign(auth.user, { id: 'coordinator-1', role: 'LogisticsCoordinator' })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    server.use(
      http.get('/api/reschedulings', () => HttpResponse.json([{
        id: 7,
        routeId: 21,
        orderId: 31,
        orderDescription: 'Pedido de prueba',
        reason: 'No se encontró al destinatario',
        requestDate: '2026-12-01T10:00:00Z',
        status: 'Pending',
        resolverCoordinatorId: 'coordinator-1',
        resolverCoordinatorName: 'Ana Coordinadora',
      }])),
      http.post('/api/reschedulings/7/resolve', () => HttpResponse.json({ detail: 'Resolución rechazada.' }, { status: 500 })),
    )

    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /Reasignar/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Resolución rechazada.')
  })
})
