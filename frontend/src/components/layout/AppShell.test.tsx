import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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

function renderShell(role: User['role']) {
  auth.user = { id: 'user-1', name: 'Ana Demo', email: 'ana@demo.dev', role }
  return render(
    <LanguageProvider>
      <ThemeProvider>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<p>Contenido protegido</p>} />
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

  it('muestra la foto de perfil en el header cuando existe', () => {
    localStorage.setItem('smart-routes.avatar', 'data:image/png;base64,abc')
    renderShell('Administrator')

    const menuButton = screen.getByRole('button', { name: 'Menú de usuario' })
    expect(menuButton.querySelector('img')).toHaveAttribute('src', 'data:image/png;base64,abc')
  })

  it('expone el estado del menú de usuario y permite cerrar sesión', async () => {
    const user = userEvent.setup()
    renderShell('Administrator')

    const menuButton = screen.getByRole('button', { name: 'Menú de usuario' })
    expect(menuButton).toHaveAttribute('aria-expanded', 'false')
    await user.click(menuButton)
    expect(menuButton).toHaveAttribute('aria-expanded', 'true')
    await user.click(within(document.getElementById('user-actions')!).getByRole('button', { name: 'Cerrar sesión' }))

    expect(auth.logout).toHaveBeenCalledOnce()
  })
})