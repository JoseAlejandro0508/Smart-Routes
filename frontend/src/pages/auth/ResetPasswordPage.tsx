// src/pages/auth/ResetPasswordPage.tsx
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertCircle, Eye, EyeOff, Lock } from 'lucide-react'
import { createResetSchema, type ResetValues } from '../../features/auth/schemas'
import { authApi } from '../../api/auth.api'
import { applyApiErrors } from '../../api/http'
import { TextField } from '../../components/ui/TextField'
import { PrimaryButton } from '../../components/ui/PrimaryButton'
import { PasswordStrength } from '../../components/auth/PasswordStrength'
import { useToast } from '../../components/ui/Toast'

export function ResetPasswordPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')
  const [showPassword, setShowPassword] = useState(false)
  const notify = useToast()

  const schema = useMemo(() => createResetSchema(t), [t])
  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(schema),
    defaultValues: { password: '', confirmPassword: '' },
  })
  const password = watch('password')

  async function onSubmit(values: ResetValues) {
    if (!token) return
    try {
      await authApi.reset({ token, newPassword: values.password })
      notify(t('profile.passwordUpdated'))
      navigate('/login', { replace: true, state: { passwordReset: true } })
    } catch (err) {
      applyApiErrors(err, setError, { fields: ['password', 'confirmPassword'] })
    }
  }

  // Sin token en la URL → no hay nada que restablecer
  if (!token) {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="grid size-14 place-items-center rounded-full bg-rose-100 text-rose-600">
          <AlertCircle size={28} />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
          {t('auth.reset.invalidTitle')}
        </h1>
        <p className="text-sm text-neutral-500">{t('auth.reset.invalidToken')}</p>
        <Link
          to="/forgot-password"
          className="mt-2 text-sm font-medium text-neutral-900 hover:underline"
        >
          {t('auth.reset.requestNew')}
        </Link>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="text-center">
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
          {t('auth.reset.title')}
        </h1>
        <p className="mt-1 text-sm text-neutral-500">{t('auth.reset.subtitle')}</p>
      </header>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <TextField
            label={t('auth.reset.password')}
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="••••••••"
            leadingIcon={<Lock size={16} />}
            error={errors.password}
            trailing={
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? t('auth.login.hidePassword') : t('auth.login.showPassword')}
                className="grid size-8 place-items-center rounded-md text-neutral-400 transition-colors hover:text-neutral-700"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            }
            {...register('password')}
          />
          <PasswordStrength password={password} />
        </div>

        <TextField
          label={t('auth.reset.confirmPassword')}
          type="password"
          autoComplete="new-password"
          placeholder="••••••••"
          leadingIcon={<Lock size={16} />}
          error={errors.confirmPassword}
          {...register('confirmPassword')}
        />

        {errors.root?.server && (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 ring-1 ring-rose-200">
            {errors.root.server.message}
          </p>
        )}

        <PrimaryButton loading={isSubmitting}>
          {isSubmitting ? t('auth.reset.submitting') : t('auth.reset.submit')}
        </PrimaryButton>

        <p className="text-xs text-neutral-400">{t('auth.reset.sessionsNote')}</p>
      </form>
    </div>
  )
}
