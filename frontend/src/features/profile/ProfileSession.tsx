// Resumen de la sesión activa: cuenta, rol e idioma.
import { useTranslation } from 'react-i18next'
import { ROLE_LABEL_KEYS } from '../../components/layout/navConfig'
import { useAuth } from '../auth/AuthProvider'
import { profileCard, profileHint, profileSectionTitle } from './profileStyles'

export function ProfileSession() {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()

  return (
    <section className={profileCard}>
      <h2 className={profileSectionTitle}>{t('profile.currentSession')}</h2>
      <p className={`mt-1 ${profileHint}`}>{t('profile.signedInAs')}</p>
      <div className="mt-3 rounded-xl border border-neutral-200 px-4 py-3">
        <p className="text-sm font-medium text-neutral-900">{user?.email}</p>
        <p className="text-xs text-neutral-500">
          {user ? t(ROLE_LABEL_KEYS[user.role]) : '—'} · {i18n.resolvedLanguage?.toUpperCase()}
        </p>
      </div>
      <p className="mt-3 text-xs text-neutral-500">{t('profile.noActivity')}</p>
    </section>
  )
}
