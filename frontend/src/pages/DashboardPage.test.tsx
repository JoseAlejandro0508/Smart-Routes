import { render, screen, waitFor } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { tokenStore } from '../api/http'
import { backendCapabilities } from '../api/capabilities'
import { server } from '../test/server'
import { DashboardPage } from './DashboardPage'

const auth = vi.hoisted(() => ({
  user: { id: 'u-1', name: 'Ana', email: 'ana@demo.dev', role: 'LogisticsCoordinator' },
  isInitializing: false,
}))

vi.mock('../features/auth/AuthProvider', () => ({
  useAuth: () => auth,
}))

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

beforeEach(() => {
  tokenStore.set('test-access-token', 'test-refresh-token')
  backendCapabilities.dashboardSummary = false
})

afterEach(() => {
  server.resetHandlers()
  tokenStore.clear()
  backendCapabilities.dashboardSummary = true
})

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/']}>
        <DashboardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('DashboardPage', () => {
  it('muestra estado Pendiente de backend cuando dashboard no disponible', async () => {
    renderPage()

    await waitFor(() => expect(screen.getAllByText('Pendiente de backend').length).toBeGreaterThan(0))
  })

  it('muestra nombre del usuario autenticado', async () => {
    renderPage()

    await waitFor(() => expect(screen.getByText(/Hola, Ana/)).toBeInTheDocument())
  })
})
