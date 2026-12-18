// Tarjeta de identidad: avatar editable, nombre, correo y rol.
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { ShieldCheck } from 'lucide-react'
import { ROLE_LABEL_KEYS } from '../../components/layout/navConfig'
import { useToast } from '../../components/ui/Toast'
import { useAvatar } from '../../hooks/useAvatar'
import { useAuth } from '../auth/AuthProvider'
import { profileCard } from './profileStyles'

export function ProfileIdentityCard() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const notify = useToast()
  const { avatar, setAvatar } = useAvatar()
  const fileRef = useRef<HTMLInputElement | null>(null)

  const initials = (user?.name ?? '?')
    .split(' ')
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()

  function onAvatarChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    if (file.size > 2 * 1024 * 1024) {
      notify(t('profile.avatarTooLarge'))
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setAvatar(String(reader.result))
      notify(t('profile.avatarUpdated'))
    }
    reader.readAsDataURL(file)
  }

  function removeAvatar() {
    setAvatar(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  return (
    <section className={`${profileCard} text-center`}>
      <div className="mx-auto flex h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-neutral-900 text-2xl font-semibold text-white">
        {avatar ? (
          <img src={avatar} alt={t('profile.avatar')} className="h-full w-full object-cover" />
        ) : (
          initials
        )}
      </div>
      <h2 className="mt-4 text-lg font-bold text-neutral-900">{user?.name}</h2>
      <p className="text-sm text-neutral-500">{user?.email}</p>
      {user && (
        <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-neutral-100 px-2.5 py-1 text-xs font-medium text-neutral-700">
          <ShieldCheck className="h-3.5 w-3.5" />
          {t(ROLE_LABEL_KEYS[user.role])}
        </span>
      )}

      <div className="mt-4 flex justify-center gap-2">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={onAvatarChange}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
        >
          {t('profile.changePhoto')}
        </button>
        {avatar && (
          <button
            type="button"
            onClick={removeAvatar}
            className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
          >
            {t('profile.removePhoto')}
          </button>
        )}
      </div>
    </section>
  )
}
