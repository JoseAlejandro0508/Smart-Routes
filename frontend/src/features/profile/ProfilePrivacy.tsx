// Privacidad: exportación de los datos del perfil y baja de cuenta.
import { useTranslation } from 'react-i18next'
import { Download, Globe2, Trash2 } from 'lucide-react'
import { useToast } from '../../components/ui/Toast'
import { useAuth } from '../auth/AuthProvider'
import { useLanguage } from '../i18n/LanguageProvider'
import { useTheme } from '../theme/ThemeProvider'
import type { NotificationPrefs } from './useNotificationPrefs'
import { profileCard, profileHint, profileSectionTitle } from './profileStyles'

export function ProfilePrivacy({ notifications }: { notifications: NotificationPrefs }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const notify = useToast()
  const { theme } = useTheme()
  const { language } = useLanguage()

  function exportData() {
    const payload = {
      exportedAt: new Date().toISOString(),
      user: user ?? null,
      preferences: {
        language,
        theme,
        notifications,
      },
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'smart-routes-profile.json'
    link.click()
    URL.revokeObjectURL(url)
    notify(t('profile.exported'))
  }

  function requestDeleteAccount() {
    if (!window.confirm(t('profile.deleteConfirm'))) return
    notify(t('profile.deleteUnavailable'))
  }

  return (
    <section className={profileCard}>
      <div className="flex items-center gap-2">
        <Globe2 className="h-5 w-5 text-neutral-500" />
        <h2 className={profileSectionTitle}>{t('profile.privacy')}</h2>
      </div>
      <p className={`mt-1 ${profileHint}`}>{t('profile.privacyHint')}</p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={exportData}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-neutral-200 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
        >
          <Download className="h-4 w-4" /> {t('profile.exportData')}
        </button>
        <button
          type="button"
          onClick={requestDeleteAccount}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-rose-200 px-4 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50"
        >
          <Trash2 className="h-4 w-4" /> {t('profile.deleteAccount')}
        </button>
      </div>
      <p className="mt-3 text-xs text-neutral-500">{t('profile.deleteAccountHint')}</p>
    </section>
  )
}
