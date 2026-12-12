import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { server } from '../../test/server'
import { ResetPasswordPage } from './ResetPasswordPage'

const reset = vi.fn()
const forgot = vi.fn()
const navigate = vi.fn()
const router = vi.hoisted(() => ({
  search: 'token=test-reset-token',
  state: null as {
    devCode?: string
    phoneNumber?: string
    maskedEmail?: string
    channel?: 'email' | 'sms' | 'local'
  } | null,
}))

vi.mock('../../features/auth/AuthProvider', () => ({
  useAuth: () => ({}),
}))

vi.mock('../../api/auth.api', () => ({
  authApi: {
    reset: async (payload: { token?: string; email?: string; code?: string; newPassword: string }) =>
      reset(payload),
    forgot: async (email: string) => forgot(email),
  },
}))

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>()
  return {
    ...actual,
    useNavigate: () => navigate,
    useSearchParams: () => [new URLSearchParams(router.search), vi.fn()],
    useLocation: () => ({ state: router.state }),
  }
})

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

beforeEach(() => {
  reset.mockReset()
  forgot.mockReset()
  navigate.mockReset()
  router.search = 'token=test-reset-token'
  router.state = null
})

afterEach(() => {
  server.resetHandlers()
})

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/reset-password?token=test-reset-token']}>
        <ResetPasswordPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('ResetPasswordPage', () => {
  it('muestra el formulario de restablecimiento con token', () => {
    renderPage()
    expect(screen.getByText('Crea tu nueva contraseña')).toBeInTheDocument()
  })

  it('restablece la contraseña y redirige al login', async () => {
    const user = userEvent.setup()
    reset.mockResolvedValue(undefined)

    renderPage()

    await user.type(screen.getByLabelText('Nueva contraseña'), 'NewPassword123!')
    await user.type(screen.getByLabelText('Confirmar nueva contraseña'), 'NewPassword123!')
    await user.click(screen.getByRole('button', { name: 'Actualizar contraseña' }))

    expect(reset).toHaveBeenCalledWith({
      token: 'test-reset-token',
      newPassword: 'NewPassword123!',
    })
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith('/login', { replace: true, state: { passwordReset: true } }),
    )
  })

  it('valida que las contraseñas coincidan', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.type(screen.getByLabelText('Nueva contraseña'), 'NewPassword123!')
    await user.type(screen.getByLabelText('Confirmar nueva contraseña'), 'OtraContrasena123!')
    await user.click(screen.getByRole('button', { name: 'Actualizar contraseña' }))

    expect(screen.getByText('Las contraseñas no coinciden')).toBeInTheDocument()
  })

  it('restablece con el código y muestra el código local', async () => {
    router.search = 'email=ana%40demo.dev'
    router.state = { devCode: '123456', maskedEmail: 'an***@demo.dev', channel: 'email' }
    const user = userEvent.setup()
    reset.mockResolvedValue(undefined)

    renderPage()

    expect(screen.getByText('Restablece con un código')).toBeInTheDocument()
    expect(screen.getByText('Escribe el código de 6 dígitos enviado a an***@demo.dev.')).toBeInTheDocument()
    expect(screen.getByTestId('dev-code')).toHaveTextContent('123456')

    await user.type(screen.getByLabelText('Código de verificación'), '123456')
    await user.type(screen.getByLabelText('Nueva contraseña'), 'NewPassword123!')
    await user.type(screen.getByLabelText('Confirmar nueva contraseña'), 'NewPassword123!')
    await user.click(screen.getByRole('button', { name: 'Actualizar contraseña' }))

    expect(reset).toHaveBeenCalledWith({
      email: 'ana@demo.dev',
      code: '123456',
      newPassword: 'NewPassword123!',
    })
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith('/login', { replace: true, state: { passwordReset: true } }),
    )
  })

  it('permite reenviar el código si no llegó', async () => {
    router.search = 'email=ana%40demo.dev'
    router.state = { devCode: '111111', maskedEmail: 'an***@demo.dev', channel: 'email' }
    forgot.mockResolvedValue({
      sent: true,
      email: 'ana@demo.dev',
      verificationChannel: 'email',
      maskedEmail: 'an***@demo.dev',
      devCode: '222222',
    })
    const user = userEvent.setup()

    renderPage()

    expect(screen.getByText('¿No recibiste el código?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reenviar código' }))

    expect(forgot).toHaveBeenCalledWith('ana@demo.dev')
    await waitFor(() => expect(screen.getByTestId('dev-code')).toHaveTextContent('222222'))
  })
})
