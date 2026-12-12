import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { tokenStore } from '../api/http'
import { TEST_ACCESS_TOKEN } from '../test/handlers/shared'
import { server } from '../test/server'
import { DashboardPage } from './DashboardPage'

const auth = vi.hoisted(() => ({
  user: { id: 'coordinator-1', name: 'Ana Demo', email: 'ana@demo.dev', role: 'LogisticsCoordinator' },
  isInitializing: false,
}))

vi.mock('../features/auth/AuthProvider', () => ({ useAuth: () => auth }))

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

beforeEach(() => {
  tokenStore.set(TEST_ACCESS_TOKEN)
  auth.user.role = 'LogisticsCoordinator'
  localStorage.removeItem('smart-routes.dashboard-alerts-seen:coordinator-1')
  server.use(
    http.get('/api/dashboard/summary', () =>
      HttpResponse.json({
        totalOrders: 42,
        activeRoutes: 7,
        pendingDeliveries: 11,
        completedDeliveries: 31,
        generatedAt: '2026-12-02T12:00:00Z',
      }),
    ),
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
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function region(name: string) {
  return screen.getByRole('region', { name })
}

describe('DashboardPage: widgets del inicio', () => {
  it('muestra el pulso de pedidos, reprogramaciones y entregas del coordinador', async () => {
    renderPage()

    // Pedidos por estado: la semilla de pruebas tiene 2 pendientes y 1 en ruta.
    await waitFor(() => expect(within(region('Pedidos por estado')).getByText('2')).toBeInTheDocument())
    expect(within(region('Pedidos por estado')).getByText('1')).toBeInTheDocument()
    expect(within(region('Pedidos por estado')).getAllByText('0')).toHaveLength(2)

    // Urgentes sin ruta: los dos pedidos urgentes pendientes de la semilla.
    expect(await within(region('Urgentes sin ruta')).findByText('Paquete de repuestos')).toBeInTheDocument()
    expect(within(region('Urgentes sin ruta')).getByText('Productos refrigerados')).toBeInTheDocument()

    // Reprogramaciones: 2 abiertas (1 pendiente + 1 en proceso) y 1 resuelta.
    expect(await within(region('Reprogramaciones')).findByText('Pendiente')).toBeInTheDocument()
    expect(within(region('Reprogramaciones')).getByText('En proceso')).toBeInTheDocument()
    expect(within(region('Reprogramaciones')).getByText('Resuelta')).toBeInTheDocument()
    expect(within(region('Reprogramaciones')).getByText('abiertas')).toBeInTheDocument()

    // Entregas por centro: 6 de 10 exitosas en Centro Habana → 60%.
    expect(await within(region('Entregas por centro')).findByText('60% éxito')).toBeInTheDocument()
    expect(within(region('Entregas por centro')).getByText('100% éxito')).toBeInTheDocument()

    // Alertas: urgentes, reprogramaciones abiertas y entregas fallidas.
    const alerts = region('Alertas operativas')
    expect(await within(alerts).findByText('Pedidos urgentes sin ruta')).toBeInTheDocument()
    expect(await within(alerts).findByText('Reprogramaciones abiertas')).toBeInTheDocument()
    expect(await within(alerts).findByText('Entregas fallidas')).toBeInTheDocument()
  })

  it('oculta los widgets de pedidos a los roles que no pueden listarlos', async () => {
    auth.user.role = 'DeliveryPerson'
    renderPage()

    expect(await screen.findByRole('region', { name: 'Reprogramaciones' })).toBeInTheDocument()
    expect(screen.queryByText('Pedidos por estado')).not.toBeInTheDocument()
    expect(screen.queryByText('Urgentes sin ruta')).not.toBeInTheDocument()
    expect(screen.queryByText('Pedidos urgentes sin ruta')).not.toBeInTheDocument()
  })

  it('muestra rutas por estado y actividad reciente', async () => {
    renderPage()

    // Semilla: ruta 201 pendiente de aprobación y ruta 202 aprobada.
    expect(await within(region('Estado de rutas')).findByText('Aprobada')).toBeInTheDocument()
    expect(within(region('Estado de rutas')).getByText('Pendiente de aprobación')).toBeInTheDocument()

    // La actividad combina rutas creadas y reprogramaciones solicitadas.
    expect(await within(region('Actividad reciente')).findByText('Ruta #201')).toBeInTheDocument()
    expect(within(region('Actividad reciente')).getByText('Reprogramación #2')).toBeInTheDocument()
  })

  it('abre el buscador global y la campana de notificaciones', async () => {
    renderPage()

    // Ctrl+K abre la paleta y Escape la cierra.
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    const search = await screen.findByRole('dialog', { name: 'Buscar' })
    const input = within(search).getByRole('textbox')
    fireEvent.change(input, { target: { value: 'rutas' } })
    expect(within(search).getByRole('button', { name: /Rutas/ })).toBeInTheDocument()
    fireEvent.keyDown(input, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Buscar' })).not.toBeInTheDocument())

    // La campana reutiliza las alertas del inicio.
    const bell = screen.getByRole('button', { name: 'Notificaciones' })
    const badge = Number(bell.textContent)
    expect(badge).toBeGreaterThan(0)

    fireEvent.click(bell)
    const notifications = await screen.findByRole('dialog', { name: 'Notificaciones' })
    expect(await within(notifications).findByText('Pedidos urgentes sin ruta')).toBeInTheDocument()
    expect(within(notifications).getByText('Entregas fallidas')).toBeInTheDocument()

    // Abrir una alerta la marca como vista: el contador baja y queda persistido.
    fireEvent.click(within(notifications).getAllByRole('link')[0])
    expect(Number(bell.textContent)).toBeLessThan(badge)
    expect(localStorage.getItem('smart-routes.dashboard-alerts-seen:coordinator-1')).toContain('"urgent"')

    // Al reabrir el menú, la alerta abierta ya no aparece; las demás siguen.
    fireEvent.click(bell)
    const reopened = await screen.findByRole('dialog', { name: 'Notificaciones' })
    expect(within(reopened).queryByText('Pedidos urgentes sin ruta')).not.toBeInTheDocument()
    expect(within(reopened).getByText('Entregas fallidas')).toBeInTheDocument()
  })
})
