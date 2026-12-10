import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { tokenStore } from '../api/http'
import { server } from '../test/server'
import { ReportesPage } from './ReportesPage'

const exportPdf = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))

vi.mock('../features/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { id: 'coord-1', name: 'Ana', email: 'ana@demo.dev', role: 'LogisticsCoordinator' },
    isInitializing: false,
  }),
}))

vi.mock('../api/capabilities', () => ({
  backendCapabilities: { dashboardSummary: false, reports: true },
  isBackendPending: () => false,
}))

vi.mock('../utils/exportPdf', () => ({ exportElementToPdf: exportPdf }))

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

beforeEach(() => {
  tokenStore.set('test-access-token')
  exportPdf.mockClear()
  server.use(
    http.get('/api/reports/generated-routes', () => HttpResponse.json({
      id: 'generated-routes',
      title: 'Rutas generadas por centro',
      description: 'Resumen por centro',
      columns: ['Centro', 'Zona', 'Prioridad', 'Rutas'],
      rows: [
        { Centro: 'Centro Habana', Zona: 'Centro', Prioridad: 'Urgente', Rutas: 12 },
        { Centro: 'Centro Norte', Zona: 'Norte', Prioridad: 'Baja', Rutas: 5 },
      ],
    })),
    http.get('/api/delivery/reports/by-center', () => HttpResponse.json([])),
    http.get('/api/reports/priority-correlation', () => HttpResponse.json({
      id: 'priority-correlation',
      title: 'Correlación prioridad-rendimiento',
      description: 'Spearman y Kendall por centro',
      columns: ['Centro', 'Análisis', 'Coeficiente de Spearman', 'Kendall τb', 'Nota'],
      rows: [
        { Centro: 'Centro Habana', 'Análisis': 'Correlación de prioridad', 'Coeficiente de Spearman': 0.83, 'Kendall τb': 0.8, Nota: 'Muestra pequeña (n<30): estimación inestable' },
      ],
    })),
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
      <MemoryRouter initialEntries={['/reportes']}>
        <ReportesPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('ReportesPage con endpoint habilitado', () => {
  it('presenta los datos en tabla y filtra por centro', async () => {
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByText('Centro Habana')).toBeInTheDocument()
    expect(screen.getByText('Centro Norte')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Filtro por centro'), 'Norte')

    expect(screen.getByText('Centro Norte')).toBeInTheDocument()
    expect(screen.queryByText('Centro Habana')).not.toBeInTheDocument()
  })

  it('aplica filtros de vista por zona y prioridad', async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('Centro Habana')
    await user.type(screen.getByLabelText('Filtro por zona'), 'Norte')

    expect(screen.getByText('Centro Norte')).toBeInTheDocument()
    expect(screen.queryByText('Centro Habana')).not.toBeInTheDocument()

    await user.clear(screen.getByLabelText('Filtro por zona'))
    await user.type(screen.getByLabelText('Filtro por prioridad'), 'Urgente')
    expect(screen.getByText('Centro Habana')).toBeInTheDocument()
    expect(screen.queryByText('Centro Norte')).not.toBeInTheDocument()
  })

  it('cambia a gráfico y exporta el contenido actual a PDF', async () => {    const user = userEvent.setup()
    renderPage()

    await screen.findByText('Centro Habana')
    await user.click(screen.getByRole('tab', { name: 'Gráfico' }))
    expect(screen.getByRole('tab', { name: 'Gráfico' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Resumen visual')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Exportar PDF' }))
    await waitFor(() => expect(exportPdf).toHaveBeenCalledWith(expect.any(HTMLElement), expect.objectContaining({
      title: 'Rutas generadas por centro',
      filename: 'reporte-generated-routes',
    })))
  })

  it('explica el coeficiente de Spearman, la muestra y la causalidad en priority-correlation', async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('Centro Habana')
    await user.selectOptions(screen.getByLabelText('Reporte a consultar'), 'priority-correlation')

    expect(await screen.findByText('Cómo leer la correlación de prioridad')).toBeInTheDocument()
    expect(screen.getByText(/ρ es el coeficiente de Spearman/)).toBeInTheDocument()
    expect(screen.getByText(/n < 5/)).toBeInTheDocument()
    expect(screen.getByText(/no implica causalidad/)).toBeInTheDocument()
    // The sample warning of the row travels from the backend.
    expect(screen.getByText(/Muestra pequeña \(n<30\)/)).toBeInTheDocument()
  })
})