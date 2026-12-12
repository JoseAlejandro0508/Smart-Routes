// From Uiverse.io by GreyD097 - https://uiverse.io/GreyD097/spicy-ape-9
// MIT License, Copyright (c) GreyD097
//
// Adaptación a React del dial de tres botones: con ratón el hover del
// contenedor despliega los tres botones en abanico (con profundidad 3D) y el
// tercio que se señala agranda el suyo; en táctil no hay hover, así que el
// primer toque abre el abanico y el segundo ejecuta la acción.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Globe, Moon, Sun, UserRound } from 'lucide-react'
import { useLanguage } from '../../features/i18n/LanguageProvider'
import { useTheme } from '../../features/theme/ThemeProvider'
import './OrbitMenu.css'

/** true en pantallas sin hover real (teléfonos, tabletas). */
function isTouch() {
  return window.matchMedia('(hover: none), (pointer: coarse)').matches
}

export function OrbitMenu() {
  const { t } = useTranslation()
  const { language, toggleLanguage } = useLanguage()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const [abierto, setAbierto] = useState(false)

  function handleAction(action: () => void) {
    // En táctil el primer toque solo abre; el segundo ya ejecuta.
    if (isTouch() && !abierto) {
      setAbierto(true)
      return
    }
    setAbierto(false)
    action()
  }

  return (
    <div
      className={`orbit-menu${abierto ? ' orbit-menu--open' : ''}`}
      onClick={(event) => {
        // Tocar el fondo del dial lo cierra.
        if (isTouch() && !(event.target as HTMLElement).closest('button')) setAbierto(false)
      }}
    >
      {/* Zonas invisibles: cada tercio dirige el botón que sale al hacer hover. */}
      <span className="orbit-menu__zone orbit-menu__zone--left" aria-hidden="true" />
      <span className="orbit-menu__zone orbit-menu__zone--middle" aria-hidden="true" />
      <span className="orbit-menu__zone orbit-menu__zone--right" aria-hidden="true" />

      <button
        type="button"
        onClick={() => handleAction(toggleLanguage)}
        aria-label={t('shell.changeLanguage')}
        title={`${t('shell.language')}: ${language === 'es' ? 'EN' : 'ES'}`}
        className="orbit-menu__action orbit-menu__action--language"
      >
        <Globe className="orbit-menu__icon" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={() => handleAction(toggleTheme)}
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
        onClick={() => handleAction(() => navigate('/perfil'))}
        aria-label={t('shell.myProfile')}
        title={t('shell.myProfile')}
        className="orbit-menu__action orbit-menu__action--profile"
      >
        <UserRound className="orbit-menu__icon" aria-hidden="true" />
      </button>
    </div>
  )
}
