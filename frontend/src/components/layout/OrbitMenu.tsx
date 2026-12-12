// Dock de acciones del header: idioma, tema y perfil.
// Cada acción es una tecla de cristal que se eleva en Z al acercarse y se
// hunde al pulsarse; el icono del tema gira en 3D al cambiar. Sin abanicos
// ni colores fuertes: la misma profundidad sobria que el resto del shell.
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { Globe, Moon, Sun, UserRound } from 'lucide-react'
import { useLanguage } from '../../features/i18n/LanguageProvider'
import { useTheme } from '../../features/theme/ThemeProvider'
import './OrbitMenu.css'

export function OrbitMenu() {
  const { t } = useTranslation()
  const { language, toggleLanguage } = useLanguage()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()

  return (
    <div className="orbit-menu">
      <button
        type="button"
        onClick={toggleLanguage}
        aria-label={t('shell.changeLanguage')}
        title={`${t('shell.language')}: ${language === 'es' ? 'EN' : 'ES'}`}
        className="orbit-menu__action orbit-menu__action--language"
      >
        <Globe className="orbit-menu__icon" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={toggleTheme}
        aria-label={theme === 'light' ? t('shell.toDark') : t('shell.toLight')}
        title={theme === 'light' ? t('shell.dark') : t('shell.light')}
        className="orbit-menu__action orbit-menu__action--theme"
      >
        {/* key: al cambiar de tema el icono se remonta y repite el giro 3D. */}
        <span key={theme} className="orbit-menu__flip">
          {theme === 'light' ? (
            <Moon className="orbit-menu__icon" aria-hidden="true" />
          ) : (
            <Sun className="orbit-menu__icon" aria-hidden="true" />
          )}
        </span>
      </button>

      <button
        type="button"
        onClick={() => navigate('/perfil')}
        aria-label={t('shell.myProfile')}
        title={t('shell.myProfile')}
        className="orbit-menu__action orbit-menu__action--profile"
      >
        <UserRound className="orbit-menu__icon" aria-hidden="true" />
      </button>
    </div>
  )
}
