import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { tokenStore } from '../api/http'
import { TEST_ACCESS_TOKEN, TEST_REFRESH_TOKEN } from '../test/handlers/shared'
import { server } from '../test/server'
import { CoordinadoresPage } from './CoordinadoresPage'
import { RepartidoresPage } from './RepartidoresPage'
import { SupervisoresPage } from './SupervisoresPage'

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

beforeEach(() => tokenStore.set(TEST_ACCESS_TOKEN, TEST_REFRESH_TOKEN))

afterEach(() => {
  server.resetHandlers()
  tokenStore.clear()
})

function renderPage(page: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(<QueryClientProvider client={client}>{page}</QueryClientProvider>)
}

describe('páginas de actores administrativos', () => {
  it('crea coordinador y envía la especialidad y centros autorizados', async () => {
    let payload: unknown
    const coordinators = [{ id: 'existing-coordinator', email: 'clara@test.dev', name: 'Clara Existente', specialty: 'Norte', authorizedCenterIds: [] as number[] }]
    server.use(
      http.get('/api/admin/manage-roles/coordinators', () => HttpResponse.json(coordinators)),
      http.get('/api/admin/distribution-center/get-all', () => HttpResponse.json([{ id: 1, name: 'Centro Habana', logisticsProgram: 'Urbano', coveredZoneIds: [] }])),
      http.post('/api/admin/manage-roles/create-coordinator-full', async ({ request }) => {
        payload = await request.json()
        coordinators.push({ id: 'coordinator-1', email: 'ana@test.dev', name: 'Ana Prueba', specialty: 'Urbano', authorizedCenterIds: [] })
        return HttpResponse.json('coordinator-1', { status: 201 })
      }),
    )
    const user = userEvent.setup()
    renderPage(<CoordinadoresPage />)

    await user.click(await screen.findByRole('button', { name: 'Nuevo coordinador' }))
    await user.type(screen.getByLabelText(/^Nombre/), 'Ana')
    await user.type(screen.getByLabelText(/^Apellidos/), 'Prueba')
    await user.type(screen.getByLabelText(/^Correo/), 'ana@test.dev')
    await user.type(screen.getByLabelText(/^Contraseña inicial/), 'Password123!')
    await user.type(screen.getByLabelText(/^Especialidad/), 'Urbano')
    await user.click(screen.getByRole('button', { name: 'Crear coordinador' }))

    await waitFor(() => expect(payload).toEqual({
      email: 'ana@test.dev',
      password: 'Password123!',
      firstName: 'Ana',
      lastName: 'Prueba',
      specialty: 'Urbano',
      authorizedCenterIds: [],
    }))
    expect(await screen.findByText('Ana Prueba')).toBeInTheDocument()
    expect(screen.getByText('Clara Existente')).toBeInTheDocument()
  })

  it('crea supervisor y envía el área de control', async () => {
    let payload: unknown
    const supervisors = [{ id: 'existing-supervisor', email: 'sofia@test.dev', name: 'Sofía Existente', controlArea: 'Sur' }]
    server.use(
      http.get('/api/admin/manage-roles/supervisors', () => HttpResponse.json(supervisors)),
      http.post('/api/admin/manage-roles/create-supervisor-full', async ({ request }) => {
        payload = await request.json()
        supervisors.push({ id: 'supervisor-1', email: 'carlos@test.dev', name: 'Carlos Prueba', controlArea: 'Operaciones' })
        return HttpResponse.json('supervisor-1', { status: 201 })
      }),
    )
    const user = userEvent.setup()
    renderPage(<SupervisoresPage />)

    await user.click(await screen.findByRole('button', { name: 'Nuevo supervisor' }))
    await user.type(screen.getByLabelText(/^Nombre/), 'Carlos')
    await user.type(screen.getByLabelText(/^Apellidos/), 'Prueba')
    await user.type(screen.getByLabelText(/^Correo/), 'carlos@test.dev')
    await user.type(screen.getByLabelText(/^Contraseña inicial/), 'Password123!')
    await user.type(screen.getByLabelText(/^Área de control/), 'Operaciones')
    await user.click(screen.getByRole('button', { name: 'Crear supervisor' }))

    await waitFor(() => expect(payload).toEqual({
      email: 'carlos@test.dev',
      password: 'Password123!',
      firstName: 'Carlos',
      lastName: 'Prueba',
      controlArea: 'Operaciones',
    }))
    expect(await screen.findByText('Carlos Prueba')).toBeInTheDocument()
    expect(screen.getByText('Sofía Existente')).toBeInTheDocument()
  })

  it('crea repartidor y envía fecha, flota y centros', async () => {
    let payload: unknown
    const deliveryPersons = [{ id: 'existing-delivery-person', email: 'marco@demo.dev', name: 'Marco Existente', dateOfBirth: '1990-04-12', fleet: 'Flota Centro', distributionCenterIds: [1] }]
    server.use(
      http.get('/api/admin/manage-roles/delivery-persons', () => HttpResponse.json(deliveryPersons)),
      http.get('/api/admin/distribution-center/get-all', () => HttpResponse.json([{ id: 1, name: 'Centro Habana', logisticsProgram: 'Urbano', coveredZoneIds: [] }])),
      http.post('/api/admin/manage-roles/create-delivery-person-full', async ({ request }) => {
        payload = await request.json()
        deliveryPersons.push({ id: 'delivery-person-1', email: 'marco@test.dev', name: 'Marco Prueba', dateOfBirth: '1990-04-12', fleet: 'Flota Centro', distributionCenterIds: [] })
        return HttpResponse.json('delivery-person-1', { status: 201 })
      }),
    )
    const user = userEvent.setup()
    renderPage(<RepartidoresPage />)

    await user.click(await screen.findByRole('button', { name: 'Nuevo repartidor' }))
    await user.type(screen.getByLabelText(/^Nombre/), 'Marco')
    await user.type(screen.getByLabelText(/^Apellidos/), 'Prueba')
    await user.type(screen.getByLabelText(/^Correo/), 'marco@test.dev')
    await user.type(screen.getByLabelText(/^Contraseña inicial/), 'Password123!')
    await user.type(screen.getByLabelText('Fecha de nacimiento'), '1990-04-12')
    await user.type(screen.getByLabelText(/^Flota/), 'Flota Centro')
    await user.click(screen.getByRole('button', { name: 'Crear repartidor' }))

    await waitFor(() => expect(payload).toEqual({
      email: 'marco@test.dev',
      password: 'Password123!',
      firstName: 'Marco',
      lastName: 'Prueba',
      birthDay: '1990-04-12',
      fleet: 'Flota Centro',
      distributionCenterIds: [],
    }))
    expect(await screen.findByText('Marco Prueba')).toBeInTheDocument()
    expect(screen.getByText('Marco Existente')).toBeInTheDocument()
  })
})