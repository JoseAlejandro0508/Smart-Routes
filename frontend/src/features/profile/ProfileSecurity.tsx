// Seguridad: cambio de contraseña (con validación y errores del servidor) y segundo factor.
import { useMemo, useState } from 'react'
import { isAxiosError } from 'axios'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { KeyRound, ShieldCheck } from 'lucide-react'
import { authApi } from '../../api/auth.api'
import { applyApiErrors, getApiErrorMessage, tokenStore } from '../../api/http'
import { PasswordStrength } from '../../components/auth/PasswordStrength'
import { PrimaryButton } from '../../components/ui/PrimaryButton'
import { TextField } from '../../components/ui/TextField'
import { useToast } from '../../components/ui/Toast'
import { createChangePasswordSchema, type ChangePasswordValues } from '../auth/schemas'
import { profileCard, profileHint, profileSectionTitle } from './profileStyles'

export function ProfileSecurity() {
  const { t } = useTranslation()
  const notify = useToast()
  const [showPassword, setShowPassword] = useState(false)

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

  return (
    <>
      <section className={profileCard}>
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-neutral-500" />
          <h2 className={profileSectionTitle}>{t('profile.changePassword')}</h2>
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
                className="absolute top-9 right-3 text-sm text-neutral-500 hover:text-neutral-700"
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

      <section className={profileCard}>
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-neutral-500" />
          <h2 className={profileSectionTitle}>{t('profile.twoFactor')}</h2>
        </div>
        <p className={`mt-1 ${profileHint}`}>{t('profile.twoFactorHint')}</p>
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
    </>
  )
}
