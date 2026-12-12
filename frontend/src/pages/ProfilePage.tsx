// src/pages/ProfilePage.tsx
// Perfil profesional: identidad, seguridad, preferencias, privacidad y sesión.
import { useMemo, useRef, useState } from 'react'
import { isAxiosError } from 'axios'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import {
  Bell,
  Check,
  Download,
  Globe2,
  KeyRound,
  Languages,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
  Trash2,
  UserRound,
} from 'lucide-react'
import { createChangePasswordSchema, type ChangePasswordValues } from '../features/auth/schemas'
import { authApi } from '../api/auth.api'
import { applyApiErrors, getApiErrorMessage, tokenStore } from '../api/http'
import { TextField } from '../components/ui/TextField'
import { PasswordStrength } from '../components/auth/PasswordStrength'
import { PrimaryButton } from '../components/ui/PrimaryButton'
import { useToast } from '../components/ui/Toast'
import { useAuth } from '../features/auth/AuthProvider'
import { useTheme } from '../features/theme/ThemeProvider'
import { useLanguage } from '../features/i18n/LanguageProvider'
import { ROLE_LABEL_KEYS } from '../components/layout/navConfig'
import { LANGUAGES, LANGUAGE_LABELS, type Language } from '../i18n'

const AVATAR_KEY = 'smart-routes.avatar'
const NOTIFICATIONS_KEY = 'smart-routes.notifications'

interface NotificationPrefs {
  email: boolean
  routes: boolean
  reports: boolean
}

function loadNotifications(): NotificationPrefs {
  try {
    const raw = localStorage.getItem(NOTIFICATIONS_KEY)
    if (raw) return { email: true, routes: true, reports: false, ...JSON.parse(raw) }
  } catch {
    // Preferencias corruptas → valores por defecto.
  }
  return { email: true, routes: true, reports: false }
}

export function ProfilePage() {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const notify = useToast()
  const { theme, toggleTheme } = useTheme()
  const { language, setLanguage } = useLanguage()
  const [showPassword, setShowPassword] = useState(false)
  const [avatar, setAvatar] = useState<string | null>(() => localStorage.getItem(AVATAR_KEY))
  const [notifications, setNotifications] = useState<NotificationPrefs>(loadNotifications)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const schema = useMemo(() => createChangePasswordSchema(t), [t])
  const {
    register,
    handleSubmit,
    setError,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      currentPassword: '',
      password: '',
      confirmPassword: '',
    },
  })
  const password = watch('password')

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
      const url = String(reader.result)
      localStorage.setItem(AVATAR_KEY, url)
      setAvatar(url)
      notify(t('profile.avatarUpdated'))
    }
    reader.readAsDataURL(file)
  }

  function removeAvatar() {
    localStorage.removeItem(AVATAR_KEY)
    setAvatar(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  function changeLanguage(next: Language) {
    setLanguage(next)
    notify(t('profile.preferencesSaved'))
  }

  function toggleNotification(key: keyof NotificationPrefs) {
    setNotifications((current) => {
      const next = { ...current, [key]: !current[key] }
      localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(next))
      return next
    })
  }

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

  async function onSubmit(values: ChangePasswordValues) {
    try {
      await authApi.changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.password,
      })
      notify(t('profile.passwordUpdated'))
      reset() // limpia el formulario tras el éxito
      // El backend revoca los refresh tokens: limpiamos la sesión y salimos
      tokenStore.clear()
      window.dispatchEvent(new CustomEvent('auth:session-expired'))
    } catch (err) {
      const applied = applyApiErrors(err, setError, {
        fields: ['currentPassword', 'password', 'confirmPassword'],
        skipRoot: true,
      })
      if (!applied) {
        if (isAxiosError(err) && err.response?.status === 400) {
          // La actual no coincide → error de CAMPO, con foco
          setError(
            'currentPassword',
            { type: 'server', message: getApiErrorMessage(err) },
            { shouldFocus: true },
          )
        } else {
          setError('root.server', { type: 'server', message: getApiErrorMessage(err) })
        }
      }
    }
  }

  const card = 'rounded-2xl border border-neutral-200 bg-white p-6'
  const sectionTitle = 'text-lg font-bold text-neutral-900'
  const hint = 'text-sm text-neutral-500'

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
          <section className={`${card} text-center`}>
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

          <section className={card}>
            <div className="flex items-center gap-2">
              <Languages className="h-5 w-5 text-neutral-400" />
              <h2 className={sectionTitle}>{t('profile.language')}</h2>
            </div>
            <p className={`mt-1 ${hint}`}>{t('profile.languageHint')}</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {LANGUAGES.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => changeLanguage(code)}
                  aria-pressed={language === code}
                  className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                    language === code
                      ? 'border-neutral-900 bg-neutral-900 text-white'
                      : 'border-neutral-200 text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  {language === code && <Check className="h-4 w-4" />}
                  {LANGUAGE_LABELS[code]}
                </button>
              ))}
            </div>
          </section>

          <section className={card}>
            <div className="flex items-center gap-2">
              {theme === 'dark' ? (
                <Moon className="h-5 w-5 text-neutral-400" />
              ) : (
                <Sun className="h-5 w-5 text-neutral-400" />
              )}
              <h2 className={sectionTitle}>{t('profile.theme')}</h2>
            </div>
            <p className={`mt-1 ${hint}`}>{t('profile.themeHint')}</p>
            <button
              type="button"
              onClick={toggleTheme}
              className="mt-4 flex w-full items-center justify-between rounded-lg border border-neutral-200 px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
            >
              <span className="flex items-center gap-2">
                <Monitor className="h-4 w-4" />
                {theme === 'dark' ? t('profile.themeDark') : t('profile.themeLight')}
              </span>
              <span className="text-xs text-neutral-400">
                {theme === 'dark' ? '🌙' : '☀️'}
              </span>
            </button>
          </section>
        </div>

        {/* ── Columna derecha: datos, seguridad, avisos, privacidad ── */}
        <div className="space-y-6 lg:col-span-2">
          <section className={card}>
            <div className="flex items-center gap-2">
              <UserRound className="h-5 w-5 text-neutral-400" />
              <h2 className={sectionTitle}>{t('profile.personalInfo')}</h2>
            </div>
            <p className={`mt-1 ${hint}`}>{t('profile.personalInfoHint')}</p>
            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-neutral-400">
                  {t('profile.name')}
                </dt>
                <dd className="mt-1 text-sm font-medium text-neutral-900">{user?.name ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-neutral-400">
                  {t('profile.email')}
                </dt>
                <dd className="mt-1 truncate text-sm font-medium text-neutral-900">{user?.email ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-neutral-400">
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

          <section className={card}>
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-neutral-400" />
              <h2 className={sectionTitle}>{t('profile.changePassword')}</h2>
            </div>
            <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-4 flex flex-col gap-4">
              <TextField
                label={t('profile.currentPassword')}
                type="password"
                autoComplete="current-password"
                error={errors.currentPassword}
                {...register('currentPassword')}
              />

              <div className="flex flex-col gap-2">
                <div className="relative">
                  <TextField
                    label={t('profile.newPassword')}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    error={errors.password}
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? t('profile.hidePassword') : t('profile.showPassword')}
                    className="absolute top-9 right-3 text-sm text-neutral-400 hover:text-neutral-700"
                  >
                    {showPassword ? '🙈' : '👁'}
                  </button>
                </div>
                <PasswordStrength password={password} />
              </div>

              <TextField
                label={t('profile.confirmPassword')}
                type="password"
                autoComplete="new-password"
                error={errors.confirmPassword}
                {...register('confirmPassword')}
              />

              {errors.root?.server && (
                <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
                  {errors.root.server.message}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <PrimaryButton type="submit" fullWidth={false} loading={isSubmitting} className="h-10">
                  {isSubmitting ? t('profile.updatingPassword') : t('profile.updatePassword')}
                </PrimaryButton>
                <p className="text-xs text-neutral-500">{t('profile.sessionsNote')}</p>
              </div>
            </form>
          </section>

          <section className={card}>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-neutral-400" />
              <h2 className={sectionTitle}>{t('profile.twoFactor')}</h2>
            </div>
            <p className={`mt-1 ${hint}`}>{t('profile.twoFactorHint')}</p>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3">
              <div>
                <p className="text-sm font-medium text-neutral-900">{t('profile.twoFactor')}</p>
                <p className="text-xs text-neutral-500">{t('profile.twoFactorHint')}</p>
              </div>
              <button
                type="button"
                onClick={() => notify(t('profile.twoFactorManageUnavailable'))}
                className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-100"
              >
                {t('profile.manage')}
              </button>
            </div>
          </section>

          <section className={card}>
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-neutral-400" />
              <h2 className={sectionTitle}>{t('profile.notifications')}</h2>
            </div>
            <p className={`mt-1 ${hint}`}>{t('profile.notificationsHint')}</p>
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
                    onClick={() => toggleNotification(key)}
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

          <section className={card}>
            <div className="flex items-center gap-2">
              <Globe2 className="h-5 w-5 text-neutral-400" />
              <h2 className={sectionTitle}>{t('profile.privacy')}</h2>
            </div>
            <p className={`mt-1 ${hint}`}>{t('profile.privacyHint')}</p>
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
            <p className="mt-3 text-xs text-neutral-400">{t('profile.deleteAccountHint')}</p>
          </section>

          <section className={card}>
            <h2 className={sectionTitle}>{t('profile.currentSession')}</h2>
            <p className={`mt-1 ${hint}`}>{t('profile.signedInAs')}</p>
            <div className="mt-3 rounded-xl border border-neutral-200 px-4 py-3">
              <p className="text-sm font-medium text-neutral-900">{user?.email}</p>
              <p className="text-xs text-neutral-500">
                {user ? t(ROLE_LABEL_KEYS[user.role]) : '—'} · {i18n.resolvedLanguage?.toUpperCase()}
              </p>
            </div>
            <p className="mt-3 text-xs text-neutral-400">{t('profile.noActivity')}</p>
          </section>
        </div>
      </div>
    </div>
  )
}
