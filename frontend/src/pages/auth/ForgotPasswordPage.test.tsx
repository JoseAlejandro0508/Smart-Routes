import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { server } from '../../test/server'
import { ForgotPasswordPage } from './ForgotPasswordPage'

const forgot = vi.fn()

vi.mock('../../features/auth/AuthProvider', () => ({
  useAuth: () => ({}),
}))

vi.mock('../../api/auth.api', () => ({
  authApi: {
    forgot: async (email: string) => forgot(email),
  },
}))

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

beforeEach(() => {
  forgot.mockReset()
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
      <MemoryRouter initialEntries={['/forgot-password']}>
        <ForgotPasswordPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('ForgotPasswordPage', () => {
  it('valida que el correo sea obligatorio', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Enviar código' }))

    expect(screen.getByText('Escribe un correo válido')).toBeInTheDocument()
  })

  it('solicita el código y muestra pantalla de confirmacion', async () => {
    const user = userEvent.setup()
    forgot.mockResolvedValue({ sent: true })

    renderPage()

    await user.type(screen.getByLabelText('Correo electrónico'), 'ana@demo.dev')
    await user.click(screen.getByRole('button', { name: 'Enviar código' }))

    expect(forgot).toHaveBeenCalledWith('ana@demo.dev')
    await waitFor(() =>
      expect(screen.getByText('Revisa tu correo o tu teléfono')).toBeInTheDocument(),
    )
    expect(screen.getAllByText(/ana@demo\.dev/).length).toBeGreaterThan(0)
  })

  it('muestra el código local y los dos caminos de recuperación', async () => {
    const user = userEvent.setup()
    forgot.mockResolvedValue({
      sent: true,
      email: 'ana@demo.dev',
      token: 'reset-token',
      verificationChannel: 'email',
      maskedEmail: 'an***@demo.dev',
      devCode: '123456',
    })

    renderPage()

    await user.type(screen.getByLabelText('Correo electrónico'), 'ana@demo.dev')
    await user.click(screen.getByRole('button', { name: 'Enviar código' }))

    await waitFor(() => expect(screen.getByTestId('dev-code')).toHaveTextContent('123456'))
    expect(screen.getByText('Enviamos el código a an***@demo.dev.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Escribir código/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Usar el enlace/i })).toHaveAttribute(
      'href',
      '/reset-password?token=reset-token',
    )
  })

  it('reenvía el código desde la pantalla de confirmación', async () => {
    const user = userEvent.setup()
    forgot
      .mockResolvedValueOnce({
        sent: true,
        email: 'ana@demo.dev',
        phoneNumber: '+52••••5678',
        devCode: '111111',
      })
      .mockResolvedValueOnce({
        sent: true,
        email: 'ana@demo.dev',
        phoneNumber: '+52••••5678',
        devCode: '222222',
      })

    renderPage()

    await user.type(screen.getByLabelText('Correo electrónico'), 'ana@demo.dev')
    await user.click(screen.getByRole('button', { name: 'Enviar código' }))
    await waitFor(() => expect(screen.getByTestId('dev-code')).toHaveTextContent('111111'))

    await user.click(screen.getByRole('button', { name: 'Reenviar código' }))

    expect(forgot).toHaveBeenCalledTimes(2)
    await waitFor(() => expect(screen.getByTestId('dev-code')).toHaveTextContent('222222'))
  })

  it('responde siempre 200 generico sin revelar si el correo existe', async () => {
    const user = userEvent.setup()
    forgot.mockResolvedValue({ sent: true })

    renderPage()

    await user.type(screen.getByLabelText('Correo electrónico'), 'inexistente@demo.dev')
    await user.click(screen.getByRole('button', { name: 'Enviar código' }))

    await waitFor(() =>
      expect(screen.getByText('Revisa tu correo o tu teléfono')).toBeInTheDocument(),
    )
  })
})
