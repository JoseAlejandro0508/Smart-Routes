// src/i18n/index.ts
// Configuración de i18next: detección de idioma, persistencia y recursos ES/EN.
// El idioma se guarda en localStorage bajo `smart-routes.language`.
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import es from './locales/es.json'
import en from './locales/en.json'

/** Idiomas soportados por la interfaz. */
export const LANGUAGES = ['es', 'en'] as const
export type Language = (typeof LANGUAGES)[number]

/** Clave de `localStorage` donde se guarda el idioma elegido. */
export const LANGUAGE_STORAGE_KEY = 'smart-routes.language'

/** Nombre de cada idioma tal como se muestra en el selector. */
export const LANGUAGE_LABELS: Record<Language, string> = {
  es: 'Español',
  en: 'English',
}

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      es: { translation: es },
      en: { translation: en },
    },
    fallbackLng: 'es',
    supportedLngs: [...LANGUAGES],
    nonExplicitSupportedLngs: true,
    interpolation: { escapeValue: false },
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: LANGUAGE_STORAGE_KEY,
      caches: ['localStorage'],
    },
  })

/** Comprueba que un valor sea un idioma soportado (p. ej. lo leído de localStorage). */
export function isLanguage(value: unknown): value is Language {
  return value === 'es' || value === 'en'
}

export default i18n
