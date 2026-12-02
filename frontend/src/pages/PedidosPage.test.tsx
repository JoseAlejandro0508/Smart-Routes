import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { tokenStore } from '../api/http'
import { resetTestDb, testDb } from '../test/handlers/data'
import { TEST_ACCESS_TOKEN, TEST_REFRESH_TOKEN } from '../test/handlers/shared'
import { server } from '../test/server'
import { PedidosPage } from './PedidosPage'

const auth = vi.hoisted(() => ({
  user: {
    id: 'test-coordinator',
    name: 'Coordinador de prueba',
    email: 'coordinator@test.dev',
    role: 'LogisticsCoordinator',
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
  tokenStore.set(TEST_ACCESS_TOKEN, TEST_REFRESH_TOKEN)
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
      <PedidosPage />
    </QueryClientProvider>,
  )
}

describe('PedidosPage', () => {
  it('permite recorrer el inicio del formulario con Tab', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Nuevo pedido' }))
    await user.tab()
    expect(screen.getByLabelText('Descripción')).toHaveFocus()
    await user.tab()
    expect(screen.getByLabelText('Tipo de entrega')).toHaveFocus()
  })

  it('valida los campos obligatorios antes de enviar el formulario', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Nuevo pedido' }))
    await user.click(screen.getByRole('button', { name: 'Registrar pedido' }))

    // Zod valida cada campo y muestra el error correspondiente
    expect(
      screen.getByText('La descripción es obligatoria'),
    ).toBeInTheDocument()
  })

  it('registra un pedido con una parada existente y lo muestra en la tabla', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Nuevo pedido' }))

    await user.type(screen.getByLabelText('Descripción'), 'Pedido de prueba')
    await user.type(screen.getByLabelText('Fecha límite'), '2026-12-01T10:30')
    await user.selectOptions(screen.getByLabelText('Centro de distribución'), '1')

    const stopSelect = await screen.findByRole('combobox', { name: /Parada/ })
    await screen.findByRole('option', { name: 'Centro · Calle 23 #456' })
    await user.selectOptions(stopSelect, '1')

    await user.click(screen.getByRole('button', { name: 'Registrar pedido' }))

    await waitFor(
      () => {
        expect(screen.queryByRole('heading', { name: 'Registrar pedido' })).not.toBeInTheDocument()
      },
      { timeout: 5000 },
    )

    expect(await screen.findByText(/Pedido de prueba/)).toBeInTheDocument()
    expect(testDb.orders[0]).toMatchObject({
      description: 'Pedido de prueba',
      zoneName: 'Centro',
    })
  })

  it('registra un pedido con una dirección y zona nuevas', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Nuevo pedido' }))
    await user.type(screen.getByLabelText('Descripción'), 'Pedido con parada nueva')
    await user.type(screen.getByLabelText('Fecha límite'), '2026-12-05T10:30')
    await user.selectOptions(screen.getByLabelText('Centro de distribución'), '1')
    await user.click(screen.getByRole('button', { name: 'Nueva dirección' }))
    await user.type(screen.getByLabelText('Dirección'), 'Calle Nueva #10')
    await user.selectOptions(screen.getByLabelText('Zona'), '2')
    await user.click(screen.getByRole('button', { name: 'Registrar pedido' }))

    await waitFor(() => expect(testDb.orders[0]?.description).toBe('Pedido con parada nueva'))
    expect(testDb.stops[0]).toMatchObject({ address: 'Calle Nueva #10', zoneId: 2, zoneName: 'Vedado' })
    expect(testDb.orders[0]).toMatchObject({ address: 'Calle Nueva #10', zoneName: 'Vedado' })
  })

  it('filtra pedidos por prioridad', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.selectOptions(screen.getByLabelText('Filtrar por prioridad'), 'Urgent')

    expect(await screen.findByText(/Paquete de repuestos/)).toBeInTheDocument()
    expect(screen.queryByText(/Documentos de contrato/)).not.toBeInTheDocument()
  })

  it.each([
    { label: 'Filtrar por zona', value: '2', expected: 'Documentos de contrato', hidden: 'Paquete de repuestos' },
    { label: 'Filtrar por tipo de entrega', value: 'Documents', expected: 'Documentos de contrato', hidden: 'Paquete de repuestos' },
    { label: 'Filtrar por estado', value: 'InRoute', expected: 'Documentos de contrato', hidden: 'Paquete de repuestos' },
  ])('filtra pedidos por $label', async ({ label, value, expected, hidden }) => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('option', { name: 'Vedado' })
    await user.selectOptions(screen.getByLabelText(label), value)

    expect(await screen.findByText(new RegExp(expected))).toBeInTheDocument()
    expect(screen.queryByText(new RegExp(hidden))).not.toBeInTheDocument()
  })

  it('busca pedidos por descripción, zona o dirección', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.type(screen.getByRole('textbox', { name: 'Buscar pedidos' }), 'Vedado')

    expect(screen.getByText(/Documentos de contrato/)).toBeInTheDocument()
    expect(screen.queryByText(/Paquete de repuestos/)).not.toBeInTheDocument()
  })

  it('deshabilita los extremos y permite avanzar y volver entre páginas', async () => {
    const user = userEvent.setup()
    const sample = testDb.orders[0]
    testDb.orders = Array.from({ length: 21 }, (_, index) => ({
      ...sample,
      id: 3000 + index,
      description: `Pedido paginado ${index + 1}`,
    }))
    renderPage()

    const previous = await screen.findByRole('button', { name: 'Anterior' })
    const next = screen.getByRole('button', { name: 'Siguiente' })
    expect(screen.getByText('21 pedidos · página 1 de 2')).toBeInTheDocument()
    expect(previous).toBeDisabled()
    expect(next).toBeEnabled()

    await user.click(next)
    expect(await screen.findByText('21 pedidos · página 2 de 2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled()
  })
})
