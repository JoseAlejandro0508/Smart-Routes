// Avisos: interruptores de notificación por correo, rutas y reportes.
import { useTranslation } from 'react-i18next'
import { Bell } from 'lucide-react'
import type { NotificationPrefs } from './useNotificationPrefs'
import { profileCard, profileHint, profileSectionTitle } from './profileStyles'

interface ProfileNotificationsProps {
  notifications: NotificationPrefs
  onToggle: (key: keyof NotificationPrefs) => void
}

export function ProfileNotifications({ notifications, onToggle }: ProfileNotificationsProps) {
  const { t } = useTranslation()

  return (
    <section className={profileCard}>
      <div className="flex items-center gap-2">
        <Bell className="h-5 w-5 text-neutral-500" />
        <h2 className={profileSectionTitle}>{t('profile.notifications')}</h2>
      </div>
      <p className={`mt-1 ${profileHint}`}>{t('profile.notificationsHint')}</p>
      <ul className="mt-4 divide-y divide-neutral-100">
        {([
          ['email', 'profile.notifEmail'],
          ['routes', 'profile.notifRoutes'],
          ['reports', 'profile.notifReports'],
        ] as const).map(([key, labelKey]) => (
          <li key={key} className="flex items-center justify-between gap-4 py-3">
            <span className="text-sm text-neutral-700">{t(labelKey)}</span>
            <button
              type="button"
              role="switch"
              aria-checked={notifications[key]}
              onClick={() => onToggle(key)}
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                notifications[key] ? 'bg-emerald-500' : 'bg-neutral-300'
              }`}
            >
              {/* left-0.5 fija el carril: sin él, el botón centra su contenido (text-align:
                  center por defecto) y el círculo se sale de la píldora. */}
              <span
                className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                  notifications[key] ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
