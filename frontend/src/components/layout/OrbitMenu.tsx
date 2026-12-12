// From Uiverse.io by GreyD097 - https://uiverse.io/GreyD097/spicy-ape-9
// MIT License, Copyright (c) GreyD097
//
// Adaptación a React del dial de tres botones: en escritorio el hover del
// contenedor despliega los tres botones en abanico y el tercio que se señala
// agranda el suyo; en móvil (sin hover) quedan alineados y se tocan directo.
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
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
      {/* Zonas invisibles: cada tercio dirige el botón que sale al hacer hover. */}
      <span className="orbit-menu__zone orbit-menu__zone--left" aria-hidden="true" />
      <span className="orbit-menu__zone orbit-menu__zone--middle" aria-hidden="true" />
      <span className="orbit-menu__zone orbit-menu__zone--right" aria-hidden="true" />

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
        {theme === 'light' ? (
          <Moon className="orbit-menu__icon" aria-hidden="true" />
        ) : (
          <Sun className="orbit-menu__icon" aria-hidden="true" />
        )}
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
