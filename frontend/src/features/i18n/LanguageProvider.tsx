// src/features/i18n/LanguageProvider.tsx
// Proveedor de idioma: expone el idioma activo y permite cambiarlo en caliente.
// i18next persiste la elección en localStorage; además sincronizamos el
// atributo `lang` de <html> para accesibilidad y para Intl.
import { createContext, useCallback, useContext, useEffect, useState } from 'react'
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
  // El idioma es estado reactivo: i18next puede resolver el idioma del
  // navegador antes de que este componente se suscriba, y los selectores
  // (p. ej. el del perfil) deben reflejar siempre el idioma real.
  const [language, setLanguageState] = useState<Language>(currentLanguage)

  useEffect(() => {
    const sync = (next?: string) => {
      const value = isLanguage(next) ? next : currentLanguage()
      setLanguageState(value)
      document.documentElement.lang = value
    }
    // Sincroniza el estado actual aunque el evento ya haya ocurrido.
    sync(instance.resolvedLanguage)
    instance.on('languageChanged', sync)
    return () => {
      instance.off('languageChanged', sync)
    }
  }, [instance])

  const setLanguage = useCallback((next: Language) => {
    // Actualiza el check al instante aunque i18next no emita el evento
    // (cambiar al idioma que ya está activo no siempre lo emite).
    setLanguageState(next)
    document.documentElement.lang = next
    void i18n.changeLanguage(next)
  }, [])

  const toggleLanguage = useCallback(() => {
    setLanguage(language === 'es' ? 'en' : 'es')
  }, [language, setLanguage])

  return (
    <LanguageContext.Provider value={{ language, setLanguage, toggleLanguage }}>
      {children}
    </LanguageContext.Provider>
  )
}

/** Hook de acceso al idioma activo y sus acciones. */
export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error('useLanguage debe usarse dentro de LanguageProvider')
  return ctx
}
