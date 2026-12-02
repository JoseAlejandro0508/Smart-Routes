import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { tokenStore } from '../api/http'
import { TEST_ACCESS_TOKEN, TEST_REFRESH_TOKEN } from '../test/handlers/shared'
import { server } from '../test/server'
import { CriteriosPage } from './CriteriosPage'

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

beforeEach(() => tokenStore.set(TEST_ACCESS_TOKEN, TEST_REFRESH_TOKEN))

afterEach(() => {
  server.resetHandlers()
  tokenStore.clear()
})

describe('CriteriosPage', () => {
  it('lista los criterios reales devueltos por el handler API', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><CriteriosPage /></QueryClientProvider>)

    expect(await screen.findByText('Equilibrio base')).toBeInTheDocument()
    expect(screen.getByText('Criterios disponibles')).toBeInTheDocument()
  })
})