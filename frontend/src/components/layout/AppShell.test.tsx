import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { User } from '../../api/auth.api'
import { LanguageProvider } from '../../features/i18n/LanguageProvider'
import { ThemeProvider } from '../../features/theme/ThemeProvider'
import { AppShell } from './AppShell'

const auth = vi.hoisted(() => ({
  user: null as User | null,
  logout: vi.fn(),
}))

vi.mock('../../features/auth/AuthProvider', () => ({ useAuth: () => ({ ...auth, isInitializing: false }) }))

function renderShell(role: User['role'], content: ReactNode = <p>Contenido protegido</p>) {
  auth.user = { id: 'user-1', name: 'Ana Demo', email: 'ana@demo.dev', role }
  return render(
    <LanguageProvider>
      <ThemeProvider>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={content} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </LanguageProvider>,
  )
}

describe('AppShell', () => {
  beforeEach(() => {
    localStorage.clear()
    auth.logout.mockClear()
  })

  it('filtra la navegación por rol y conserva acceso al contenido', () => {
    renderShell('LogisticsCoordinator')

    expect(screen.getByRole('link', { name: 'Pedidos' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Administración' })).not.toBeInTheDocument()
    expect(screen.getByText('Contenido protegido')).toBeInTheDocument()
  })

  it('muestra la foto de perfil en el menú lateral cuando existe', () => {
    localStorage.setItem('smart-routes.avatar', 'data:image/png;base64,abc')
    renderShell('Administrator')

    expect(document.querySelector('img[src="data:image/png;base64,abc"]')).toBeInTheDocument()
  })

  it('permite cerrar sesión desde el menú lateral', async () => {
    const user = userEvent.setup()
    renderShell('Administrator')

    await user.click(screen.getByRole('button', { name: 'Cerrar sesión' }))

    expect(auth.logout).toHaveBeenCalledOnce()
  })

  it('tapa los ojos de los bichitos mientras se escribe una contraseña', async () => {
    const user = userEvent.setup()
    renderShell('Administrator', <input type="password" aria-label="Nueva contraseña" />)

    await user.click(screen.getByLabelText('Nueva contraseña'))
    expect(document.querySelector('[data-eyes="cover"]')).toBeInTheDocument()

    await user.tab()
    expect(document.querySelector('[data-eyes="cover"]')).not.toBeInTheDocument()
  })
})