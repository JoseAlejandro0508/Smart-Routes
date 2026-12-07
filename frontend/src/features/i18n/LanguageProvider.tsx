// src/features/i18n/LanguageProvider.tsx
// Proveedor de idioma: expone el idioma activo y permite cambiarlo en caliente.
// i18next persiste la elección en localStorage; además sincronizamos el
// atributo `lang` de <html> para accesibilidad y para Intl.
import { createContext, useCallback, useContext, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import i18n, { isLanguage, type Language } from '../../i18n'

interface LanguageContextValue {
  language: Language
  setLanguage: (language: Language) => void
  toggleLanguage: () => void
}

const LanguageContext = createContext<LanguageContextValue | null>(null)

function currentLanguage(): Language {
  return isLanguage(i18n.resolvedLanguage) ? i18n.resolvedLanguage : 'es'
}

/** Proveedor de idioma. Debe envolver la app (dentro de i18next). */
export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const { i18n: instance } = useTranslation()

  useEffect(() => {
    const language = currentLanguage()
    document.documentElement.lang = language
    if (i18n.resolvedLanguage !== language) void i18n.changeLanguage(language)
  }, [instance.language])

  const setLanguage = useCallback((language: Language) => {
    void i18n.changeLanguage(language)
    document.documentElement.lang = language
  }, [])

  const toggleLanguage = useCallback(() => {
    setLanguage(currentLanguage() === 'es' ? 'en' : 'es')
  }, [setLanguage])

  return (
    <LanguageContext.Provider value={{ language: currentLanguage(), setLanguage, toggleLanguage }}>
      {children}
    </LanguageContext.Provider>
  )
}

/** Hook de acceso al idioma activo y sus acciones. */
export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error('useLanguage debe usarse dentro de <LanguageProvider>')
  return ctx
}
