import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { tokenStore } from '../api/http'
import { resetTestDb, testDb } from '../test/handlers/data'
import { TEST_ACCESS_TOKEN, TEST_REFRESH_TOKEN } from '../test/handlers/shared'
import { server } from '../test/server'
import { PedidosPage } from './PedidosPage'

// i18n no resuelve orders.fields.* en este entorno de prueba; mockeamos useTranslation
// con los valores en inglés para que los selectores por texto funcionen.
const EN: Record<string, string> = {
  'orders.new': 'New order',
  'orders.closeForm': 'Close form',
  'orders.createTitle': 'Register order',
  'orders.created': 'Order registered',
  'orders.createError': 'Could not register order',
  'orders.duplicate': 'Duplicate order',
  'orders.classify': 'Classify',
  'orders.classifying': 'Classifying…',
  'orders.classified': 'Order reclassified',
  'orders.classifyTitle': 'Classify order #{{id}}',
  'orders.classifyError': 'Could not reclassify',
  'orders.classifyForbidden': 'Forbidden',
  'orders.classifyConflict': 'Conflict',
  'orders.classifyNotFound': 'Not found',
  'orders.cancel': 'Cancel',
  'orders.summary': '{{count}} orders · page {{page}} of {{total}}',
  'orders.previous': 'Previous',
  'orders.next': 'Next',
  'orders.stopType': 'Stop type',
  'orders.eyebrow': 'Operations',
  'orders.title': 'Order bank',
  'orders.subtitle': 'Browse, filter and register orders',
  'orders.fields.description': 'Description',
  'orders.fields.descriptionPlaceholder': 'e.g. Spare parts package',
  'orders.fields.deliveryType': 'Delivery type',
  'orders.fields.priority': 'Priority',
  'orders.fields.weight': 'Weight (kg)',
  'orders.fields.entryDate': 'Entry date',
  'orders.fields.deadline': 'Deadline',
  'orders.fields.center': 'Distribution center',
  'orders.fields.centerLoading': 'Loading centers…',
  'orders.fields.centerUnavailable': 'Centers not available',
  'orders.fields.centerSelect': 'Select a center',
  'orders.fields.centerForbidden': 'Centers forbidden',
  'orders.fields.stop': 'Stop',
  'orders.fields.existingStop': 'Existing stop',
  'orders.fields.newAddress': 'New address',
  'orders.fields.address': 'Address',
  'orders.fields.addressPlaceholder': 'Street, number and references',
  'orders.fields.zone': 'Zone',
  'orders.fields.zoneLoading': 'Loading zones…',
  'orders.fields.zoneUnavailable': 'Zones not available',
  'orders.fields.zoneSelect': 'Select a zone',
  'orders.fields.zonesForbidden': 'Zones forbidden',
  'orders.fields.stopSelect': 'Select existing stop',
  'orders.fields.stopSelectPlaceholder': 'Select a stop',
  'orders.fields.priorityKeep': 'Keep current priority',
  'orders.fields.deliveryTypeKeep': 'Keep current delivery type',
  'orders.types.Parcel': 'Parcel',
  'orders.types.Documents': 'Documents',
  'orders.types.Perishable': 'Perishable',
  'orders.priorities.Low': 'Low',
  'orders.priorities.Medium': 'Medium',
  'orders.priorities.Urgent': 'Urgent',
  'orders.statuses.Pending': 'Pending',
  'orders.statuses.InRoute': 'In route',
  'orders.statuses.Delivered': 'Delivered',
  'orders.statuses.Returned': 'Returned',
  'orders.saving': 'Saving…',
  'orders.search': 'Search orders',
  'orders.searchPlaceholder': 'Search by description, zone or address',
  'orders.filterZone': 'Filter by zone',
  'orders.allZones': 'All zones',
  'orders.zonesError': 'Zones could not be loaded.',
  'orders.retry': 'Retry',
  'orders.filterType': 'Filter by delivery type',
  'orders.allTypes': 'All types',
  'orders.filterPriority': 'Filter by priority',
  'orders.allPriorities': 'All priorities',
  'orders.filterStatus': 'Filter by status',
  'orders.allStatuses': 'All statuses',
  'orders.loading': 'Loading orders…',
  'orders.error': 'Orders could not be loaded.',
  'orders.empty': 'No orders match the filters.',
  'orders.columns.order': 'Order',
  'orders.columns.destination': 'Destination',
  'orders.columns.type': 'Type',
  'orders.columns.priority': 'Priority',
  'orders.columns.status': 'Status',
  'orders.columns.deadline': 'Deadline',
  'orders.columns.actions': 'Actions',
}

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, string | number>) => {
      let value = EN[key] ?? key
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          value = value.replace(new RegExp(`{{${k}}}`, 'g'), String(v))
        }
      }
      return value
    },
    i18n: { resolvedLanguage: 'en' },
  }),
}))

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

    await user.click(await screen.findByRole('button', { name: 'New order' }))
    await user.tab()
    const descInput = document.querySelector('[name="description"]') as HTMLInputElement
    expect(descInput).toHaveFocus()
    await user.tab()
    expect(document.querySelector('select[name="deliveryType"]')).toHaveFocus()
  })

  it('valida los campos obligatorios antes de enviar el formulario', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'New order' }))
    await user.click(screen.getByRole('button', { name: 'Register order' }))

    // Zod valida cada campo y muestra el error correspondiente
    expect(screen.getByText('La descripción es obligatoria')).toBeInTheDocument()
  })

  it('registra un pedido con una parada existente y lo muestra en la tabla', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'New order' }))

    const descInput = document.querySelector('[name="description"]') as HTMLInputElement
    await user.type(descInput, 'Pedido de prueba')
    const deadlineInput = document.querySelector('input[type="datetime-local"]') as HTMLInputElement
    await user.type(deadlineInput, '2026-12-01T10:30')
    const centerSelect = document.querySelector('select[name="distributionCenterId"]') as HTMLSelectElement;
    await user.selectOptions(centerSelect, '1')

    const stopSelect = await screen.findByRole('combobox', { name: /Stop/ })
    await screen.findByRole('option', { name: 'Centro · Calle 23 #456' })
    await user.selectOptions(stopSelect, '1')

    await user.click(screen.getByRole('button', { name: 'Register order' }))

    await waitFor(
      () => {
        expect(screen.queryByRole('heading', { name: 'Register order' })).not.toBeInTheDocument()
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

    await user.click(await screen.findByRole('button', { name: 'New order' }))
    const descInput = document.querySelector('[name="description"]') as HTMLInputElement
    await user.type(descInput, 'Pedido con parada nueva')
    const deadlineInput = document.querySelector('input[type="datetime-local"]') as HTMLInputElement
    await user.type(deadlineInput, '2026-12-05T10:30')
    const centerSelect = document.querySelector('select[name="distributionCenterId"]') as HTMLSelectElement;
    await user.selectOptions(centerSelect, '1')
    await user.click(screen.getByRole('button', { name: 'New address' }))
    const addressInput = await screen.findByRole('textbox', { name: /Address/ }) as HTMLInputElement
    await user.type(addressInput, 'Calle Nueva #10')
    const zoneSelect = document.querySelector('#new-stop-zone') as HTMLSelectElement
    await user.selectOptions(zoneSelect, '2')
    await user.click(screen.getByRole('button', { name: 'Register order' }))

    await waitFor(() => expect(testDb.orders[0]?.description).toBe('Pedido con parada nueva'))
    expect(testDb.stops[0]).toMatchObject({ address: 'Calle Nueva #10', zoneId: 2, zoneName: 'Vedado' })
    expect(testDb.orders[0]).toMatchObject({ address: 'Calle Nueva #10', zoneName: 'Vedado' })
  })

  it('filtra pedidos por prioridad', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.selectOptions(await screen.findByLabelText('Filter by priority') as HTMLSelectElement, 'Urgent')

    expect(await screen.findByText(/Paquete de repuestos/)).toBeInTheDocument()
    expect(screen.queryByText(/Documentos de contrato/)).not.toBeInTheDocument()
  })

  it.each([
    { label: 'Filter by zone', value: '2', expected: 'Documentos de contrato', hidden: 'Paquete de repuestos' },
    { label: 'Filter by delivery type', value: 'Documents', expected: 'Documentos de contrato', hidden: 'Paquete de repuestos' },
    { label: 'Filter by status', value: 'InRoute', expected: 'Documentos de contrato', hidden: 'Paquete de repuestos' },
  ])('filtra pedidos por $label', async ({ label, value, expected, hidden }) => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('option', { name: 'Vedado' })
    await user.selectOptions(await screen.findByLabelText(label) as HTMLSelectElement, value)

    expect(await screen.findByText(new RegExp(expected))).toBeInTheDocument()
    expect(screen.queryByText(new RegExp(hidden))).not.toBeInTheDocument()
  })

  it('busca pedidos por descripción, zona o dirección', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.type(document.querySelector('input[placeholder*="Search"]') as HTMLInputElement, 'Vedado')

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

    const previous = await screen.findByRole('button', { name: 'Previous' })
    const next = screen.getByRole('button', { name: 'Next' })
    expect(screen.getByText('21 orders · page 1 of 2')).toBeInTheDocument()
    expect(previous).toBeDisabled()
    expect(next).toBeEnabled()

    await user.click(next)
    expect(await screen.findByText('21 orders · page 2 of 2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
  })
})
