// Tarjeta de sesión enriquecida con acceso directo al perfil.
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowRight } from 'lucide-react'
import { ROLE_LABEL_KEYS } from '../../../components/layout/navConfig'
import { useAuth } from '../../auth/AuthProvider'

export function SessionCard() {
  const { t } = useTranslation()
  const { user } = useAuth()

  if (!user) return null

  const initials = user.name
    .split(' ')
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()

  return (
    <section
      aria-label={t('dashboard.insights.session.title')}
      className="card-enter rounded-2xl border border-neutral-200 bg-white p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-sm font-semibold text-white">
            {initials}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-neutral-900">{user.name}</p>
            <p className="truncate text-xs text-neutral-500">{user.email}</p>
            <p className="mt-1 inline-flex rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-600">
              {t(ROLE_LABEL_KEYS[user.role])}
            </p>
          </div>
        </div>
        <Link
          to="/perfil"
          className="press-3d inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-1.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50"
        >
          {t('dashboard.insights.session.profile')} <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </section>
  )
}
