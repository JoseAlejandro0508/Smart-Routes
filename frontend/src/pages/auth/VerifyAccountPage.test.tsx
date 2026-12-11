import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { server } from '../../test/server'
import { ToastProvider } from '../../components/ui/Toast'
import { VerifyAccountPage } from './VerifyAccountPage'

const navigate = vi.fn()

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>()
  return {
    ...actual,
    useNavigate: () => navigate,
  }
})

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

beforeEach(() => {
  navigate.mockReset()
})

afterEach(() => {
  server.resetHandlers()
})

function renderPage(state?: {
  email?: string
  maskedEmail?: string
  phoneNumber?: string
  channel?: 'email' | 'sms' | 'local'
  devCode?: string
}) {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[{ pathname: '/verify-account', state }]}>
        <VerifyAccountPage />
      </MemoryRouter>
    </ToastProvider>,
  )
}

async function typeCode(user: ReturnType<typeof userEvent.setup>, code: string) {
  const inputs = screen.getAllByRole('textbox')
  for (const [index, digit] of code.split('').entries()) {
    await user.type(inputs[index], digit)
  }
}

describe('VerifyAccountPage', () => {
  it('vuelve al registro si no hay correo en el state', async () => {
    renderPage()

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/register', { replace: true }))
  })

  it('muestra el código de desarrollo y lo canjea para ir al login', async () => {
    const user = userEvent.setup()
    renderPage({ email: 'nueva@demo.dev', phoneNumber: '+52••••5678', devCode: '123456' })

    expect(screen.getByTestId('dev-code')).toHaveTextContent('123456')

    await typeCode(user, '123456')
    await user.click(screen.getByRole('button', { name: 'Verificar código' }))

    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith('/login', {
        replace: true,
        state: { verifiedEmail: 'nueva@demo.dev' },
      }),
    )
    expect(await screen.findByRole('status')).toHaveTextContent('Cuenta verificada')
  })

  it('muestra el error cuando el código no coincide', async () => {
    const user = userEvent.setup()
    renderPage({ email: 'nueva@demo.dev', phoneNumber: '+52••••5678', devCode: '123456' })

    await typeCode(user, '000000')
    await user.click(screen.getByRole('button', { name: 'Verificar código' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Código inválido o expirado')
    expect(navigate).not.toHaveBeenCalled()
  })

  it('reenvía un código nuevo', async () => {
    const user = userEvent.setup()
    renderPage({ email: 'nueva@demo.dev', maskedEmail: 'nu***@demo.dev', devCode: '123456' })

    await user.click(screen.getByRole('button', { name: 'Reenviar código' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Te enviamos un código nuevo')
    expect(screen.getByRole('button', { name: /Reenviar en/ })).toBeDisabled()
  })
})
