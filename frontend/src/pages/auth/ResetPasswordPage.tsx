// src/pages/auth/ResetPasswordPage.tsx
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertCircle, Eye, EyeOff, Lock, MessageSquare } from 'lucide-react'
import {
  createResetSchema,
  createResetSmsSchema,
  type ResetSmsValues,
  type ResetValues,
} from '../../features/auth/schemas'
import { authApi, type VerificationChannel } from '../../api/auth.api'
import { applyApiErrors } from '../../api/http'
import { TextField } from '../../components/ui/TextField'
import { PrimaryButton } from '../../components/ui/PrimaryButton'
import { PasswordStrength } from '../../components/auth/PasswordStrength'
import { useToast } from '../../components/ui/Toast'

/** Página de restablecimiento: acepta el enlace clásico o el código enviado por correo o SMS. */
export function ResetPasswordPage() {
  const { t } = useTranslation()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')
  const email = searchParams.get('email')
  const location = useLocation()
  const info = location.state as {
    devCode?: string | null
    phoneNumber?: string
    maskedEmail?: string
    channel?: VerificationChannel
  } | null

  if (token) {
    return <LinkResetForm token={token} />
  }

  if (email) {
    return (
      <SmsResetForm
        email={email}
        initialDevCode={info?.devCode ?? null}
        phoneNumber={info?.phoneNumber}
        maskedEmail={info?.maskedEmail}
        initialChannel={info?.channel}
      />
    )
  }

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

/** Restablecimiento con el enlace que trae el token en la URL. */
function LinkResetForm({ token }: { token: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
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
    try {
      await authApi.reset({ token, newPassword: values.password })
      notify(t('profile.passwordUpdated'))
      navigate('/login', { replace: true, state: { passwordReset: true } })
    } catch (err) {
      applyApiErrors(err, setError, { fields: ['password', 'confirmPassword'] })
    }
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

/** Restablecimiento con el código de un solo uso. */
function SmsResetForm({
  email,
  initialDevCode,
  phoneNumber: initialPhone,
  maskedEmail: initialMaskedEmail,
  initialChannel,
}: {
  email: string
  initialDevCode: string | null
  phoneNumber?: string
  maskedEmail?: string
  initialChannel?: VerificationChannel
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const notify = useToast()
  const [showPassword, setShowPassword] = useState(false)
  const [devCode, setDevCode] = useState<string | null>(initialDevCode)
  const [phoneNumber, setPhoneNumber] = useState(initialPhone)
  const [maskedEmail, setMaskedEmail] = useState(initialMaskedEmail)
  const [channel, setChannel] = useState<VerificationChannel | undefined>(initialChannel)
  const [resendCooldown, setResendCooldown] = useState(0)

  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = setInterval(() => setResendCooldown((seconds) => seconds - 1), 1000)
    return () => clearInterval(timer)
  }, [resendCooldown])

  const schema = useMemo(() => createResetSmsSchema(t), [t])
  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ResetSmsValues>({
    resolver: zodResolver(schema),
    defaultValues: { code: '', password: '', confirmPassword: '' },
  })
  const password = watch('password')

  async function onSubmit(values: ResetSmsValues) {
    try {
      await authApi.reset({ email, code: values.code, newPassword: values.password })
      notify(t('profile.passwordUpdated'))
      navigate('/login', { replace: true, state: { passwordReset: true } })
    } catch (err) {
      applyApiErrors(err, setError, { fields: ['code', 'password', 'confirmPassword'] })
    }
  }

  async function handleResend() {
    try {
      const result = await authApi.forgot(email)
      setDevCode(result.devCode ?? null)
      setPhoneNumber(result.phoneNumber ?? phoneNumber)
      setMaskedEmail(result.maskedEmail ?? maskedEmail)
      setChannel(result.verificationChannel ?? channel)
      notify(t('auth.reset.codeResent'))
      setResendCooldown(60)
    } catch (err) {
      applyApiErrors(err, setError, { skipRoot: false })
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="text-center">
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
          {t('auth.reset.smsTitle')}
        </h1>
        <p className="mt-1 text-sm text-neutral-500">
          {channel === 'sms' && phoneNumber
            ? t('auth.reset.smsSubtitle', { phone: phoneNumber })
            : t('auth.reset.emailSubtitle', { email: maskedEmail ?? email })}
        </p>
      </header>

      {devCode && (
        <p
          data-testid="dev-code"
          className="rounded-lg bg-amber-50 px-3 py-2 text-center text-sm text-amber-800 ring-1 ring-amber-200"
        >
          {t('auth.reset.devCode', { code: devCode })}
        </p>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
        <TextField
          label={t('auth.reset.code')}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="000000"
          leadingIcon={<MessageSquare size={16} />}
          error={errors.code}
          {...register('code')}
        />

        <div className="flex flex-col gap-1">
          <p className="text-xs text-neutral-500">{t('auth.reset.noCode')}</p>
          <button
            type="button"
            onClick={handleResend}
            disabled={resendCooldown > 0 || isSubmitting}
            className="self-start text-sm font-medium text-neutral-900 hover:underline disabled:opacity-50 disabled:no-underline"
          >
            {resendCooldown > 0
              ? t('auth.reset.resendIn', { seconds: resendCooldown })
              : t('auth.reset.resend')}
          </button>
        </div>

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
