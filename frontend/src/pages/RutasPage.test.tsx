import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { tokenStore } from '../api/http'
import { resetTestDb, testDb } from '../test/handlers/data'
import { TEST_ACCESS_TOKEN } from '../test/handlers/shared'
import { server } from '../test/server'
import { RutasPage } from './RutasPage'

const auth = vi.hoisted(() => ({
  user: {
    id: 'test-supervisor',
    name: 'Supervisor de prueba',
    email: 'supervisor@test.dev',
    role: 'OperationsSupervisor',
  },
  isInitializing: false,
}))

vi.mock('../features/auth/AuthProvider', () => ({
  useAuth: () => auth,
}))

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

beforeEach(() => {
  resetTestDb()
  tokenStore.set(TEST_ACCESS_TOKEN)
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
      <RutasPage />
    </QueryClientProvider>,
  )
}

describe('RutasPage (supervisor)', () => {
  it('no inventa un estado ni permite revisar si la API no devuelve el estado', async () => {
    server.use(http.get('/api/routes/filter', () => HttpResponse.json([
      { ...testDb.routes[0], status: undefined },
    ])))
    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('heading', { name: 'Ruta #201' })

    await user.selectOptions(screen.getByLabelText('Estado'), 'PendingApproval')
    expect(await screen.findAllByText('—')).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Aprobar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Rechazar' })).not.toBeInTheDocument()
  })

  it('muestra la revisión si la API devuelve status PendingApproval', async () => {
    server.use(
      http.get('/api/routes/filter', () => HttpResponse.json([
        { ...testDb.routes[0], status: 'PendingApproval' },
      ])),
    )
    renderPage()

    await screen.findByRole('heading', { name: 'Ruta #201' })
    expect(screen.getByRole('button', { name: 'Aprobar' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rechazar' })).toBeInTheDocument()
  })

  it('muestra el estado En modificación que deriva el backend', async () => {
    server.use(http.get('/api/routes/filter', () => HttpResponse.json([
      { ...testDb.routes[0], status: 'InModification' },
    ])))
    renderPage()

    // 1 badge en tabla + 1 badge en detalle lateral (el <option> del filtro se excluye con selector span)
    expect(await screen.findAllByText('En modificación', { selector: 'span' })).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Aprobar' })).not.toBeInTheDocument()
  })

  it('exige una observación antes de rechazar una ruta pendiente', async () => {
    server.use(
      http.get('/api/routes/filter', () => HttpResponse.json([
        { ...testDb.routes[0], status: 'PendingApproval' },
      ])),
    )
    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('heading', { name: 'Ruta #201' })
    await user.click(screen.getByRole('button', { name: 'Rechazar' }))

    expect(screen.getByText('Escribe una observación antes de rechazar la ruta.')).toBeInTheDocument()
  })

  it('aprueba una ruta pendiente', async () => {
    server.use(
      http.get('/api/routes/filter', () => HttpResponse.json([
        { ...testDb.routes[0], status: 'PendingApproval' },
      ])),
    )
    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('heading', { name: 'Ruta #201' })
    await user.click(screen.getByRole('button', { name: 'Aprobar' }))

    await waitFor(() => expect(testDb.reviews[201]).toBe('Approved'))
  })

  it('rechaza con observación y actualiza la revisión', async () => {
    server.use(
      http.get('/api/routes/filter', () => HttpResponse.json([
        { ...testDb.routes[0], status: 'PendingApproval' },
      ])),
    )
    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('heading', { name: 'Ruta #201' })
    await user.type(screen.getByPlaceholderText('Observaciones para la revisión o el rechazo'), 'Ajustar carga')
    const criterion = screen.getByLabelText(/Criterio para re-confección/) as HTMLSelectElement
    const option = Array.from(criterion.options).find((candidate) => candidate.value !== '')
    await user.selectOptions(criterion, option!.value)
    await user.click(screen.getByRole('button', { name: 'Rechazar' }))

    await waitFor(() => expect(testDb.reviews[201]).toBe('Rejected'))
  })

  it('asocia los errores de validación del formulario de generación a sus controles', async () => {
    Object.assign(auth.user, { id: 'test-coordinator', role: 'LogisticsCoordinator' })
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Generar ruta' }))
    await user.tab()
    expect(screen.getByLabelText('Fecha programada')).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('combobox', { name: /Centro de distribución/ })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Generar ruta' }))

    const deliveryPersonField = screen.getByRole('combobox', { name: /Repartidor/ })
    expect(deliveryPersonField).toHaveAttribute('aria-invalid', 'true')
    expect(deliveryPersonField).toHaveAttribute('aria-describedby', 'route-delivery-person-error')
    expect(screen.getByText('Selecciona un repartidor', { selector: 'span' })).toHaveAttribute('id', 'route-delivery-person-error')
  })
})
