// src/features/i18n/LanguageToggle.tsx
// Botón compacto ES/EN para el topbar. Cambia el idioma en caliente.
import { Languages } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLanguage } from './LanguageProvider'

export function LanguageToggle() {
  const { t } = useTranslation()
  const { language, toggleLanguage } = useLanguage()
  const next = language === 'es' ? 'EN' : 'ES'

  return (
    <button
      type="button"
      onClick={toggleLanguage}
      aria-label={t('shell.changeLanguage')}
      title={`${t('shell.language')}: ${next}`}
      className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold uppercase tracking-wide text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900"
    >
      <Languages className="h-4 w-4" />
      <span>{next}</span>
    </button>
  )
}
