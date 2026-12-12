import { AxiosError } from 'axios'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { tokenStore } from '../../api/http'
import { server } from '../../test/server'
import { LoginPage } from './LoginPage'

function unauthorizedError(message: string): AxiosError {
  return new AxiosError(message, 'ERR_BAD_REQUEST', undefined as any, undefined, {
    status: 401,
    statusText: 'Unauthorized',
    headers: {},
    config: {} as any,
    data: { title: 'Unauthorized', detail: message },
  })
}

function unconfirmedEmailError(): AxiosError {
  return new AxiosError('Forbidden', 'ERR_BAD_REQUEST', undefined as any, undefined, {
    status: 403,
    statusText: 'Forbidden',
    headers: {},
    config: {} as any,
    data: { title: 'Confirma tu correo electrónico antes de iniciar sesión', status: 403 },
  })
}

const auth = vi.hoisted(() => ({
  user: null,
  isInitializing: false,
  login: vi.fn(),
}))

vi.mock('../../features/auth/AuthProvider', () => ({
  useAuth: () => auth,
}))

const navigate = vi.fn()

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>()
  return {
    ...actual,
    useNavigate: () => navigate,
    useLocation: () => ({ state: null }),
  }
})

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

beforeEach(() => {
  tokenStore.clear()
  navigate.mockReset()
  auth.login.mockReset()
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
      <MemoryRouter initialEntries={['/login']}>
        <LoginPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('LoginPage', () => {
  it('valida los campos obligatorios antes de enviar', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }))

    expect(screen.getByText('Escribe un correo válido')).toBeInTheDocument()
    expect(screen.getByText('La contraseña es obligatoria')).toBeInTheDocument()
  })

  it('inicia sesión exitosamente y redirige al inicio', async () => {
    const user = userEvent.setup()
    auth.login.mockResolvedValue({
      accessToken: 'access-test',
      refreshToken: 'refresh-test',
    } as never)

    renderPage()

    await user.type(screen.getByLabelText('Correo electrónico'), 'ana@demo.dev')
    await user.type(screen.getByLabelText('Contraseña'), 'Password123!')
    await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }))

    expect(auth.login).toHaveBeenCalledWith('ana@demo.dev', 'Password123!')
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/', { replace: true }))
  })

  it('lleva a verificar el correo cuando la cuenta no está confirmada (403)', async () => {
    const user = userEvent.setup()
    auth.login.mockRejectedValue(unconfirmedEmailError())

    renderPage()

    await user.type(screen.getByLabelText('Correo electrónico'), 'nueva@demo.dev')
    await user.type(screen.getByLabelText('Contraseña'), 'Password123!')
    await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }))

    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith('/verify-account?email=nueva%40demo.dev', {
        state: { email: 'nueva@demo.dev' },
      }),
    )
  })

  it('redirige a 2FA cuando el correo requiere segundo factor', async () => {
    const user = userEvent.setup()
    auth.login.mockResolvedValue({
      requiresTwoFactor: true,
      challengeToken: 'challenge-test-token',
    } as never)

    renderPage()

    await user.type(screen.getByLabelText('Correo electrónico'), 'sofia@demo.dev')
    await user.type(screen.getByLabelText('Contraseña'), 'Password123!')
    await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }))

    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith('/two-factor', {
        state: expect.objectContaining({ challengeToken: 'challenge-test-token' }),
      }),
    )
  })

  it('muestra error de credenciales inválidas (401)', async () => {
    const user = userEvent.setup()
    auth.login.mockRejectedValue(unauthorizedError('Credenciales inválidas'))

    renderPage()

    await user.type(screen.getByLabelText('Correo electrónico'), 'ana@demo.dev')
    await user.type(screen.getByLabelText('Contraseña'), 'wrong')
    await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }))

    await waitFor(() =>
      expect(screen.getByText('Credenciales inválidas')).toBeInTheDocument(),
    )
  })

  it('guarda el email cuando se marca "Recuérdame"', async () => {
    const user = userEvent.setup()
    auth.login.mockResolvedValue({
      accessToken: 'access-test',
      refreshToken: 'refresh-test',
    } as never)

    renderPage()

    await user.type(screen.getByLabelText('Correo electrónico'), 'ana@demo.dev')
    await user.type(screen.getByLabelText('Contraseña'), 'Password123!')
    await user.click(screen.getByLabelText('Recuérdame'))
    await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }))

    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1))
    expect(localStorage.getItem('auth.rememberEmail')).toBe('ana@demo.dev')
  })
})
