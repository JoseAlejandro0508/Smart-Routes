import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { server } from '../../test/server'
import { ToastProvider } from '../../components/ui/Toast'
import { RegisterPage } from './RegisterPage'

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

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={['/register']}>
          <RegisterPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

async function fillForm(user: ReturnType<typeof userEvent.setup>, email: string) {
  await user.type(screen.getByLabelText('Nombre completo'), 'Nueva Persona')
  await user.type(screen.getByLabelText('Correo electrónico'), email)
  await user.type(screen.getByLabelText(/Teléfono/), '+52 55 1234 5678')
  await user.type(screen.getByLabelText('Contraseña'), 'Password1!')
  await user.type(screen.getByLabelText('Confirmar contraseña'), 'Password1!')
  await user.click(screen.getByLabelText('Acepto los términos y condiciones'))
}

describe('RegisterPage', () => {
  it('valida los campos obligatorios antes de enviar', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(screen.getAllByText('Este campo es obligatorio').length).toBeGreaterThan(0)
    expect(screen.getByText('Escribe un correo válido')).toBeInTheDocument()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('avisa en tiempo real de que un correo está disponible', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.type(screen.getByLabelText('Correo electrónico'), 'nueva@demo.dev')

    await waitFor(
      () => expect(screen.getByText('Este correo está disponible.')).toBeInTheDocument(),
      { timeout: 3000 },
    )
  })

  it('avisa en tiempo real de que un correo ya está registrado y bloquea el envío', async () => {
    const user = userEvent.setup()
    renderPage()

    await fillForm(user, 'ana@demo.dev')

    await waitFor(
      () => expect(screen.getByText('Este correo ya está registrado.')).toBeInTheDocument(),
      { timeout: 3000 },
    )

    await user.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/ya está registrado/i))
    expect(navigate).not.toHaveBeenCalled()
  })

  it('registra una cuenta nueva y pide el código', async () => {
    const user = userEvent.setup()
    renderPage()

    await fillForm(user, 'nueva@demo.dev')

    await waitFor(
      () => expect(screen.getByText('Este correo está disponible.')).toBeInTheDocument(),
      { timeout: 3000 },
    )

    await user.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith('/verify-account?email=nueva%40demo.dev', {
        replace: true,
        state: {
          email: 'nueva@demo.dev',
          maskedEmail: 'nu***@demo.dev',
          phoneNumber: '+52••••5678',
          channel: 'local',
          devCode: '123456',
        },
      }),
    )
    expect(await screen.findByRole('status')).toHaveTextContent('Te enviamos un código')
  })

  it('permite registrarse sin teléfono (el código llega al correo)', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.type(screen.getByLabelText('Nombre completo'), 'Nueva Persona')
    await user.type(screen.getByLabelText('Correo electrónico'), 'sintelfono@demo.dev')
    await user.type(screen.getByLabelText('Contraseña'), 'Password1!')
    await user.type(screen.getByLabelText('Confirmar contraseña'), 'Password1!')
    await user.click(screen.getByLabelText('Acepto los términos y condiciones'))

    await waitFor(
      () => expect(screen.getByText('Este correo está disponible.')).toBeInTheDocument(),
      { timeout: 3000 },
    )

    await user.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith(
        '/verify-account?email=sintelfono%40demo.dev',
        expect.objectContaining({
          state: expect.objectContaining({ email: 'sintelfono@demo.dev', channel: 'local' }),
        }),
      ),
    )
  })
})
