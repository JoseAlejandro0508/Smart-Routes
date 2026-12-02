import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { tokenStore } from '../../api/http'
import { server } from '../../test/server'
import { TEST_ACCESS_TOKEN, TEST_REFRESH_TOKEN } from '../../test/handlers/shared'
import { AuthProvider, useAuth } from './AuthProvider'

const navigate = vi.fn()

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>()
  return {
    ...actual,
    useNavigate: () => navigate,
  }
})

// Componente de prueba que expone las acciones de Auth
function TestComponent() {
  const { user, isInitializing, login, logout } = useAuth()
  return (
    <div>
      {isInitializing ? <p>Restaurando sesión…</p> : null}
      {!user && !isInitializing ? (
        <div>
          <p>Sin sesión</p>
          <button onClick={() => login('ana@demo.dev', 'Password123!')}>Login</button>
        </div>
      ) : null}
      {user ? (
        <div>
          <p>Usuario: {user.name}</p>
          <button onClick={logout}>Cerrar sesión</button>
        </div>
      ) : null}
    </div>
  )
}

function renderWithAuth() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider>
          <TestComponent />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

beforeEach(() => {
  tokenStore.clear()
  navigate.mockReset()
})

afterEach(() => {
  server.resetHandlers()
  tokenStore.clear()
})

describe('AuthProvider', () => {
  it('muestra estado sin sesión cuando no hay token', () => {
    renderWithAuth()
    expect(screen.getByText('Sin sesión')).toBeInTheDocument()
  })

  it('restaura la sesión al recargar si hay token', async () => {
    tokenStore.set(TEST_ACCESS_TOKEN, TEST_REFRESH_TOKEN)
    renderWithAuth()

    await waitFor(() => expect(screen.getByText('Usuario: Ana Demo')).toBeInTheDocument())
  })

  it('hace login y muestra al usuario', async () => {
    renderWithAuth()

    await userEvent.click(screen.getByRole('button', { name: 'Login' }))

    await waitFor(() => expect(screen.getByText('Usuario: Ana Demo')).toBeInTheDocument())
    expect(tokenStore.access).toBe(TEST_ACCESS_TOKEN)
    expect(tokenStore.refresh).toBe(TEST_REFRESH_TOKEN)
  })

  it('hace logout, limpia tokens y redirige a login', async () => {
    tokenStore.set(TEST_ACCESS_TOKEN, TEST_REFRESH_TOKEN)
    renderWithAuth()

    await waitFor(() => expect(screen.getByText('Usuario: Ana Demo')).toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))

    expect(tokenStore.access).toBeNull()
    expect(tokenStore.refresh).toBeNull()
    await waitFor(() => expect(screen.getByText('Sin sesión')).toBeInTheDocument())
    expect(navigate).toHaveBeenCalledWith('/login', { replace: true })
  })

  it('cierra sesión ante el evento auth:session-expired', async () => {
    tokenStore.set(TEST_ACCESS_TOKEN, TEST_REFRESH_TOKEN)
    renderWithAuth()

    await waitFor(() => expect(screen.getByText('Usuario: Ana Demo')).toBeInTheDocument(), { timeout: 5000 })

    window.dispatchEvent(new CustomEvent('auth:session-expired'))

    expect(tokenStore.access).toBeNull()
    expect(tokenStore.refresh).toBeNull()
    await waitFor(() => expect(screen.getByText('Sin sesión')).toBeInTheDocument())
    expect(navigate).toHaveBeenCalledWith('/login', { replace: true })
  })
})
