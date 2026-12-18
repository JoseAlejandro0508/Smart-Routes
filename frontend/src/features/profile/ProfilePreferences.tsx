// Preferencias del perfil: idioma de la interfaz y tema claro/oscuro.
import { useTranslation } from 'react-i18next'
import { Check, Languages, Monitor, Moon, Sun } from 'lucide-react'
import { useToast } from '../../components/ui/Toast'
import { LANGUAGES, LANGUAGE_LABELS, type Language } from '../../i18n'
import { useLanguage } from '../i18n/LanguageProvider'
import { useTheme } from '../theme/ThemeProvider'
import { profileCard, profileHint, profileSectionTitle } from './profileStyles'

export function ProfilePreferences() {
  const { t } = useTranslation()
  const notify = useToast()
  const { theme, toggleTheme } = useTheme()
  const { language, setLanguage } = useLanguage()

  function changeLanguage(next: Language) {
    setLanguage(next)
    notify(t('profile.preferencesSaved'))
  }

  return (
    <>
      <section className={profileCard}>
        <div className="flex items-center gap-2">
          <Languages className="h-5 w-5 text-neutral-500" />
          <h2 className={profileSectionTitle}>{t('profile.language')}</h2>
        </div>
        <p className={`mt-1 ${profileHint}`}>{t('profile.languageHint')}</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {LANGUAGES.map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => changeLanguage(code)}
              aria-pressed={language === code}
              className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                language === code
                  ? 'border-neutral-900 bg-neutral-900 text-white'
                  : 'border-neutral-200 text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              {language === code && <Check className="h-4 w-4" />}
              {LANGUAGE_LABELS[code]}
            </button>
          ))}
        </div>
      </section>

      <section className={profileCard}>
        <div className="flex items-center gap-2">
          {theme === 'dark' ? (
            <Moon className="h-5 w-5 text-neutral-500" />
          ) : (
            <Sun className="h-5 w-5 text-neutral-500" />
          )}
          <h2 className={profileSectionTitle}>{t('profile.theme')}</h2>
        </div>
        <p className={`mt-1 ${profileHint}`}>{t('profile.themeHint')}</p>
        <button
          type="button"
          onClick={toggleTheme}
          className="mt-4 flex w-full items-center justify-between rounded-lg border border-neutral-200 px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
        >
          <span className="flex items-center gap-2">
            <Monitor className="h-4 w-4" />
            {theme === 'dark' ? t('profile.themeDark') : t('profile.themeLight')}
          </span>
          <span className="text-xs text-neutral-500">
            {theme === 'dark' ? '🌙' : '☀️'}
          </span>
        </button>
      </section>
    </>
  )
}
