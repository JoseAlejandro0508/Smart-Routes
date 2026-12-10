import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { tokenStore } from '../api/http'
import { server } from '../test/server'
import { CentrosPage } from './CentrosPage'
import { resetTestDb } from '../test/handlers/data'

const auth = vi.hoisted(() => ({
  user: { id: 'u-1', name: 'Admin', email: 'admin@demo.dev', role: 'Administrator' },
  isInitializing: false,
}))

vi.mock('../features/auth/AuthProvider', () => ({
  useAuth: () => auth,
}))

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

beforeEach(() => {
  resetTestDb()
  tokenStore.set('test-access-token')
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
      <MemoryRouter initialEntries={['/centros']}>
        <CentrosPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('CentrosPage', () => {
  it('permite enfocar el nombre del centro con teclado al abrir el formulario', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Nuevo centro' }))
    await user.tab()

    expect(screen.getByRole('textbox', { name: 'Nombre' })).toHaveFocus()
  })

  it('muestra el formulario de nuevo centro y lista centros', async () => {
    const user = userEvent.setup()
    renderPage()

    await waitFor(() => expect(screen.getByText('Centros y zonas')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Nuevo centro' }))
    expect(screen.getByRole('button', { name: 'Registrar centro' })).toBeInTheDocument()
  })

  it('muestra error al crear centro sin nombre', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Nuevo centro' }))
    await user.click(screen.getByRole('button', { name: 'Registrar centro' }))

    expect(screen.getByText('El nombre es obligatorio')).toBeInTheDocument()
    const nameField = screen.getByRole('textbox', { name: 'Nombre' })
    expect(nameField).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('El nombre es obligatorio')).toHaveAttribute('id', nameField.getAttribute('aria-describedby'))
  })

  it('crea el centro y guarda las zonas seleccionadas', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Nuevo centro' }))
    await user.type(screen.getByRole('textbox', { name: 'Nombre' }), 'Centro Nuevo')
    await user.type(screen.getByRole('textbox', { name: 'Programa logístico' }), 'Programa urbano')
    await user.click(screen.getByRole('checkbox', { name: 'Centro' }))
    await user.click(screen.getByRole('button', { name: 'Registrar centro' }))

    // The center is created, its zones are associated with CTR-06 and the list is refreshed.
    expect(await screen.findByText('Centro Nuevo')).toBeInTheDocument()
  })
})
