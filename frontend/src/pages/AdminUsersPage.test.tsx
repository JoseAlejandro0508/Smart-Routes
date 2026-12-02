import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { tokenStore } from '../api/http'
import { server } from '../test/server'
import { AdminUsersPage } from './AdminUsersPage'

const auth = vi.hoisted(() => ({
  user: { id: 'u-1', name: 'Admin', email: 'admin@demo.dev', role: 'Administrator' },
  isInitializing: false,
}))

vi.mock('../features/auth/AuthProvider', () => ({
  useAuth: () => auth,
}))

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

beforeEach(() => {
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
      <MemoryRouter initialEntries={['/admin']}>
        <AdminUsersPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('AdminUsersPage', () => {
  it('muestra la pagina de gestion de usuarios', async () => {
    renderPage()

    await waitFor(() => expect(screen.getByText('Administración')).toBeInTheDocument())
  })

  it('muestra estado vacío cuando no hay usuarios registrados', async () => {
    server.use(http.get('/api/admin/manage-roles/users', () => HttpResponse.json([])))
    renderPage()

    const emptyMessage = await screen.findByText('No hay usuarios registrados')
    expect(emptyMessage.parentElement).toHaveAttribute('role', 'status')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('guarda el rol seleccionado y confirma el éxito', async () => {
    let payload: unknown
    server.use(
      http.get('/api/admin/manage-roles/users', () => HttpResponse.json([
        { id: 'user-1', name: 'Marco Demo', email: 'marco@demo.dev', role: 'LogisticsCoordinator', active: true },
      ])),
      http.put('/api/admin/manage-roles/users/user-1/role', async ({ request }) => {
        payload = await request.json()
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const user = userEvent.setup()
    renderPage()

    const roleSelector = await screen.findByRole('combobox', { name: 'Nuevo rol para Marco Demo' })
    await user.selectOptions(roleSelector, 'DeliveryPerson')
    await user.click(screen.getByRole('button', { name: /Guardar/ }))

    expect(await screen.findByRole('status')).toHaveTextContent('Rol actualizado correctamente.')
    expect(payload).toEqual({ role: 'DeliveryPerson' })
  })

  it('muestra el error cuando no se puede actualizar el rol', async () => {
    server.use(
      http.get('/api/admin/manage-roles/users', () => HttpResponse.json([
        { id: 'user-1', name: 'Marco Demo', email: 'marco@demo.dev', role: 'LogisticsCoordinator', active: true },
      ])),
      http.put('/api/admin/manage-roles/users/user-1/role', () => HttpResponse.json({ detail: 'No se pudo guardar.' }, { status: 500 })),
    )
    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('combobox', { name: 'Nuevo rol para Marco Demo' })
    await user.click(screen.getByRole('button', { name: /Guardar/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar.')
  })
})
