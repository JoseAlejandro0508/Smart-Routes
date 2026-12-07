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

    await user.click(screen.getByRole('button', { name: 'Enviar enlace' }))

    expect(screen.getByText('Escribe un correo válido')).toBeInTheDocument()
  })

  it('solicita el enlace y muestra pantalla de confirmacion', async () => {
    const user = userEvent.setup()
    forgot.mockResolvedValue(undefined)

    renderPage()

    await user.type(screen.getByLabelText('Correo electrónico'), 'ana@demo.dev')
    await user.click(screen.getByRole('button', { name: 'Enviar enlace' }))

    expect(forgot).toHaveBeenCalledWith('ana@demo.dev')
    await waitFor(() =>
      expect(screen.getByText('Revisa tu correo')).toBeInTheDocument(),
    )
    expect(screen.getByText(/ana@demo\.dev/)).toBeInTheDocument()
  })

  it('responde siempre 200 generico sin revelar si el correo existe', async () => {
    const user = userEvent.setup()
    forgot.mockResolvedValue(undefined)

    renderPage()

    await user.type(screen.getByLabelText('Correo electrónico'), 'inexistente@demo.dev')
    await user.click(screen.getByRole('button', { name: 'Enviar enlace' }))

    await waitFor(() =>
      expect(screen.getByText('Revisa tu correo')).toBeInTheDocument(),
    )
  })
})
