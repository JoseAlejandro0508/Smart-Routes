import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { AxiosError } from 'axios'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { server } from '../../test/server'
import { TwoFactorPage } from './TwoFactorPage'

function axiosError(message: string): AxiosError {
  return new AxiosError(message, 'ERR_BAD_REQUEST', undefined as any, undefined, {
    status: 400,
    statusText: 'Bad Request',
    headers: {},
    config: {} as any,
    data: { title: 'Error', detail: message },
  })
}

const verify2FA = vi.fn()
const resend2FA = vi.fn()

vi.mock('../../features/auth/AuthProvider', () => ({
  useAuth: () => ({ verify2FA }),
}))

vi.mock('../../api/auth.api', () => ({
  authApi: {
    resend2FA: async (challengeToken: string) => resend2FA(challengeToken),
  },
}))

const navigate = vi.fn()

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>()
  return {
    ...actual,
    useNavigate: () => navigate,
    useLocation: () => ({
      state: {
        challengeToken: 'test-challenge-token',
        channel: 'local',
        email: 'nu***@demo.dev',
        devCode: '123456',
      },
    }),
  }
})

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

beforeEach(() => {
  verify2FA.mockReset()
  resend2FA.mockReset()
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
      <MemoryRouter initialEntries={['/two-factor']}>
        <TwoFactorPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function typeCode(user: ReturnType<typeof userEvent.setup>, code: string) {
  const inputs = Array.from({ length: 6 }, (_, i) =>
    screen.getByLabelText(`Dígito ${i + 1} del código`)
  )
  for (let i = 0; i < code.length; i++) {
    await user.clear(inputs[i])
    await user.type(inputs[i], code[i])
  }
}

describe('TwoFactorPage', () => {
  it('muestra el formulario de verificacion', () => {
    renderPage()
    expect(screen.getByText('Verificación en dos pasos')).toBeInTheDocument()
    expect(screen.getByLabelText('Dígito 1 del código')).toBeInTheDocument()
    expect(screen.getByTestId('dev-code')).toHaveTextContent('123456')
  })

  it('verifica el código exitosamente y redirige al inicio', async () => {
    const user = userEvent.setup()
    verify2FA.mockResolvedValue(undefined)

    renderPage()

    await typeCode(user, '123456')
    await user.click(screen.getByRole('button', { name: 'Verificar código' }))

    expect(verify2FA).toHaveBeenCalledWith('test-challenge-token', '123456')
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/', { replace: true }))
  })

  it('muestra error cuando el código es incorrecto', async () => {
    const user = userEvent.setup()
    verify2FA.mockRejectedValue(axiosError('Código incorrecto o expirado'))

    renderPage()

    await typeCode(user, '000000')
    await user.click(screen.getByRole('button', { name: 'Verificar código' }))

    await waitFor(() =>
      expect(screen.getByText('Código incorrecto o expirado')).toBeInTheDocument(),
    )
  })

  it('valida que se requieran exactamente 6 digitos', async () => {
    const user = userEvent.setup()
    renderPage()

    await typeCode(user, '123')
    await user.click(screen.getByRole('button', { name: 'Verificar código' }))

    expect(screen.getByText('El código debe tener exactamente 6 dígitos')).toBeInTheDocument()
  })

  it('reenvia el codigo de verificacion', async () => {
    const user = userEvent.setup()
    resend2FA.mockResolvedValue(undefined)

    renderPage()

    await user.click(screen.getByRole('button', { name: 'Reenviar código' }))

    expect(resend2FA).toHaveBeenCalledWith('test-challenge-token')
  })
})
