// src/pages/ProfilePage.tsx
// Perfil profesional: identidad, seguridad, preferencias, privacidad y sesión.
// Cada sección vive en su propio componente bajo features/profile.
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ProfileIdentityCard } from '../features/profile/ProfileIdentityCard'
import { ProfileNotifications } from '../features/profile/ProfileNotifications'
import { ProfilePersonalInfo } from '../features/profile/ProfilePersonalInfo'
import { ProfilePreferences } from '../features/profile/ProfilePreferences'
import { ProfilePrivacy } from '../features/profile/ProfilePrivacy'
import { ProfileSecurity } from '../features/profile/ProfileSecurity'
import { ProfileSession } from '../features/profile/ProfileSession'
import { useNotificationPrefs } from '../features/profile/useNotificationPrefs'

export function ProfilePage() {
  const { t } = useTranslation()
  const { notifications, toggleNotification } = useNotificationPrefs()

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-900">{t('profile.title')}</h1>
          <p className="mt-1 text-sm text-neutral-500">{t('profile.subtitle')}</p>
        </div>
        <Link
          to="/"
          className="text-sm font-medium text-neutral-600 hover:text-neutral-900 hover:underline"
        >
          {t('profile.backHome')}
        </Link>
      </header>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* ── Columna izquierda: identidad + preferencias ── */}
        <div className="space-y-6">
          <ProfileIdentityCard />
          <ProfilePreferences />
        </div>

        {/* ── Columna derecha: datos, seguridad, avisos, privacidad ── */}
        <div className="space-y-6 lg:col-span-2">
          <ProfilePersonalInfo />
          <ProfileSecurity />
          <ProfileNotifications notifications={notifications} onToggle={toggleNotification} />
          <ProfilePrivacy notifications={notifications} />
          <ProfileSession />
        </div>
      </div>
    </div>
  )
}
