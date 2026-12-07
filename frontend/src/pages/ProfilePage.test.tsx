import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { tokenStore } from '../api/http'
import { server } from '../test/server'
import { ThemeProvider } from '../features/theme/ThemeProvider'
import { LanguageProvider } from '../features/i18n/LanguageProvider'
import { ProfilePage } from './ProfilePage'

const auth = vi.hoisted(() => ({
  user: { id: 'u-1', name: 'Ana', email: 'ana@demo.dev', role: 'LogisticsCoordinator' },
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
      <ThemeProvider>
        <LanguageProvider>
          <MemoryRouter initialEntries={['/perfil']}>
            <ProfilePage />
          </MemoryRouter>
        </LanguageProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  )
}

describe('ProfilePage', () => {
  it('permite enfocar el campo actual y avanzar con Tab', async () => {
    const user = userEvent.setup()
    renderPage()

    const current = screen.getByLabelText('Contraseña actual')
    current.focus()
    expect(current).toHaveFocus()

    await user.tab()
    expect(screen.getByLabelText('Nueva contraseña')).toHaveFocus()
  })

  it('muestra el formulario de cambiar contrasena', async () => {
    renderPage()

    await waitFor(() => expect(screen.getByText('Cambiar contraseña')).toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Actualizar contraseña' })).toBeInTheDocument()
  })

  it('valida que se rellenen todos los campos', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Actualizar contraseña' }))

    expect(screen.getByText('Escribe tu contraseña actual')).toBeInTheDocument()
  })

  it('asocia el error 400 de contraseña actual al campo correspondiente', async () => {
    server.use(
      http.post('/api/auth/change-password', () => HttpResponse.json({
        title: 'Bad Request',
        detail: 'La contraseña actual no coincide.',
        status: 400,
      }, { status: 400 })),
    )
    const user = userEvent.setup()
    renderPage()

    await user.type(screen.getByLabelText('Contraseña actual'), 'OldPassword1!')
    await user.type(screen.getByLabelText('Nueva contraseña'), 'NewPassword2!')
    await user.type(screen.getByLabelText('Confirmar nueva contraseña'), 'NewPassword2!')
    await user.click(screen.getByRole('button', { name: 'Actualizar contraseña' }))

    expect(await screen.findByText('La contraseña actual no coincide.')).toBeInTheDocument()
    expect(screen.getByLabelText('Contraseña actual')).toHaveAttribute('aria-invalid', 'true')
  })

  it('rechaza localmente una contraseña nueva igual a la actual', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.type(screen.getByLabelText('Contraseña actual'), 'SamePassword1!')
    await user.type(screen.getByLabelText('Nueva contraseña'), 'SamePassword1!')
    await user.type(screen.getByLabelText('Confirmar nueva contraseña'), 'SamePassword1!')
    await user.click(screen.getByRole('button', { name: 'Actualizar contraseña' }))

    expect(screen.getByText('La nueva debe ser distinta de la actual')).toBeInTheDocument()
  })
})
