import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { tokenStore } from '../api/http'
import { TEST_ACCESS_TOKEN, TEST_REFRESH_TOKEN } from '../test/handlers/shared'
import { server } from '../test/server'
import { DashboardPage } from './DashboardPage'

const auth = vi.hoisted(() => ({
  user: { id: 'coordinator-1', name: 'Ana Demo', email: 'ana@demo.dev', role: 'LogisticsCoordinator' },
  isInitializing: false,
}))

vi.mock('../features/auth/AuthProvider', () => ({ useAuth: () => auth }))
vi.mock('../api/capabilities', () => ({
  backendCapabilities: { dashboardSummary: true, reports: false },
  isBackendPending: () => false,
}))

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

beforeEach(() => {
  tokenStore.set(TEST_ACCESS_TOKEN, TEST_REFRESH_TOKEN)
  server.use(http.get('/api/dashboard/summary', () => HttpResponse.json({
    totalOrders: 42,
    activeRoutes: 7,
    pendingDeliveries: 11,
    completedDeliveries: 31,
    generatedAt: '2026-12-02T12:00:00Z',
  })))
})

afterEach(() => {
  server.resetHandlers()
  tokenStore.clear()
})

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}><MemoryRouter><DashboardPage /></MemoryRouter></QueryClientProvider>)
}

describe('DashboardPage con resumen habilitado', () => {
  it('muestra los KPIs que corresponden al coordinador', async () => {
    renderPage()

    expect(await screen.findByText('42')).toBeInTheDocument()
    expect(screen.getByText('7')).toBeInTheDocument()
    expect(screen.getByText('11')).toBeInTheDocument()
    expect(screen.getByText('31')).toBeInTheDocument()
    expect(screen.getByText('Hola, Ana')).toBeInTheDocument()
  })
})