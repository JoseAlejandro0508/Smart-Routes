import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { server } from '../../test/server'
import { ResetPasswordPage } from './ResetPasswordPage'

const reset = vi.fn()
const navigate = vi.fn()

vi.mock('../../features/auth/AuthProvider', () => ({
  useAuth: () => ({}),
}))

vi.mock('../../api/auth.api', () => ({
  authApi: {
    reset: async (payload: { token: string; newPassword: string }) => reset(payload),
  },
}))

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>()
  return {
    ...actual,
    useNavigate: () => navigate,
    useSearchParams: () =>
      [new URLSearchParams('token=test-reset-token'), vi.fn()],
  }
})

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

beforeEach(() => {
  reset.mockReset()
  navigate.mockReset()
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
})
