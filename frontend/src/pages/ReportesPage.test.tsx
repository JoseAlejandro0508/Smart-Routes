import { render, screen, waitFor } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { tokenStore } from '../api/http'
import { backendCapabilities } from '../api/capabilities'
import { server } from '../test/server'
import { ReportesPage } from './ReportesPage'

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
  backendCapabilities.reports = false
})

afterEach(() => {
  server.resetHandlers()
  tokenStore.clear()
  backendCapabilities.reports = true
})

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/reportes']}>
        <ReportesPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('ReportesPage', () => {
  it('muestra estado Pendiente de backend para reportes', async () => {
    renderPage()

    await waitFor(() => expect(screen.getByText('Reportes pendientes de backend')).toBeInTheDocument())
  })

  it('muestra el reporte real de entregas por centro', async () => {
    renderPage()

    await waitFor(() => expect(screen.getByText('Entregas por centro')).toBeInTheDocument())
  })
})
