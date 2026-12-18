import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import i18n from '../../i18n'
import { LanguageProvider, useLanguage } from './LanguageProvider'

function Probe() {
  const { language, setLanguage } = useLanguage()
  return (
    <div>
      <p data-testid="active">{language}</p>
      <button type="button" onClick={() => setLanguage('es')}>Español</button>
      <button type="button" onClick={() => setLanguage('en')}>English</button>
    </div>
  )
}

describe('LanguageProvider', () => {
  afterEach(async () => {
    await i18n.changeLanguage('es')
  })

  it('refleja el idioma real de i18next al montar', async () => {
    await i18n.changeLanguage('en')

    render(
      <LanguageProvider>
        <Probe />
      </LanguageProvider>,
    )

    expect(screen.getByTestId('active')).toHaveTextContent('en')
  })

  it('cambia el idioma al pulsar otra opción', async () => {
    await i18n.changeLanguage('en')
    const user = userEvent.setup()

    render(
      <LanguageProvider>
        <Probe />
      </LanguageProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'Español' }))

    expect(screen.getByTestId('active')).toHaveTextContent('es')
    expect(document.documentElement.lang).toBe('es')
    await vi.waitFor(() => expect(i18n.resolvedLanguage).toBe('es'))
  })
})
