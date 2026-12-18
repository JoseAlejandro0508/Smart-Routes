// Datos personales del usuario (solo lectura) y rol actual.
import { useTranslation } from 'react-i18next'
import { UserRound } from 'lucide-react'
import { ROLE_LABEL_KEYS } from '../../components/layout/navConfig'
import { useAuth } from '../auth/AuthProvider'
import { profileCard, profileHint, profileSectionTitle } from './profileStyles'

export function ProfilePersonalInfo() {
  const { t } = useTranslation()
  const { user } = useAuth()

  return (
    <section className={profileCard}>
      <div className="flex items-center gap-2">
        <UserRound className="h-5 w-5 text-neutral-500" />
        <h2 className={profileSectionTitle}>{t('profile.personalInfo')}</h2>
      </div>
      <p className={`mt-1 ${profileHint}`}>{t('profile.personalInfoHint')}</p>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
            {t('profile.name')}
          </dt>
          <dd className="mt-1 text-sm font-medium text-neutral-900">{user?.name ?? '—'}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
            {t('profile.email')}
          </dt>
          <dd className="mt-1 truncate text-sm font-medium text-neutral-900">{user?.email ?? '—'}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
            {t('profile.role')}
          </dt>
          <dd className="mt-1 text-sm font-medium text-neutral-900">
            {user ? t(ROLE_LABEL_KEYS[user.role]) : '—'}
          </dd>
        </div>
      </dl>
      <p className="mt-4 rounded-lg bg-neutral-50 px-3 py-2 text-xs text-neutral-500">
        {t('profile.readOnlyHint')}
      </p>
    </section>
  )
}
