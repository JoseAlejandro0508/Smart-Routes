// src/pages/auth/ForgotPasswordPage.tsx
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { Link2, Mail, MailCheck, MessageSquare } from 'lucide-react'
import { createForgotSchema, type ForgotValues } from '../../features/auth/schemas'
import { authApi, type ForgotResponse } from '../../api/auth.api'
import { applyApiErrors, getApiErrorMessage } from '../../api/http'
import { TextField } from '../../components/ui/TextField'
import { PrimaryButton } from '../../components/ui/PrimaryButton'
import { useToast } from '../../components/ui/Toast'

export function ForgotPasswordPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const notify = useToast()
  const [result, setResult] = useState<ForgotResponse | null>(null)
  const [submittedEmail, setSubmittedEmail] = useState('')
  const [resendCooldown, setResendCooldown] = useState(0)

  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = setInterval(() => setResendCooldown((seconds) => seconds - 1), 1000)
    return () => clearInterval(timer)
  }, [resendCooldown])

  const schema = useMemo(() => createForgotSchema(t), [t])
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ForgotValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '' },
  })

  async function onSubmit(values: ForgotValues) {
    try {
      const response = await authApi.forgot(values.email)
      setSubmittedEmail(values.email)
      // La API real siempre devuelve un objeto; el respaldo cubre dobles de prueba.
      setResult(response ?? { sent: true })
    } catch (err) {
      applyApiErrors(err, setError, { fields: ['email'] })
    }
  }

  async function handleResend() {
    try {
      const response = await authApi.forgot(result?.email ?? submittedEmail)
      setResult(response ?? { sent: true })
      notify(t('auth.forgot.resent'))
      setResendCooldown(60)
    } catch (err) {
      notify(getApiErrorMessage(err))
    }
  }

  // Pantalla 2: confirmación con los dos caminos (código y enlace clásico).
  if (result) {
    const email = result.email ?? submittedEmail
    const channel = result.verificationChannel ?? (result.phoneNumber ? 'sms' : 'local')
    const destination =
      channel === 'sms'
        ? result.phoneNumber
        : (result.maskedEmail ?? result.email ?? email)
    const codePath = `/reset-password?email=${encodeURIComponent(email)}`

    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="grid size-14 place-items-center rounded-full bg-emerald-100 text-emerald-700">
          <MailCheck size={28} />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
          {t('auth.forgot.checkTitle')}
        </h1>
        <p className="text-sm text-neutral-500">
          {t('auth.forgot.checkBody', { email })}
        </p>
        {destination && (
          <p className="text-sm text-neutral-500">
            {channel === 'sms'
              ? t('auth.forgot.smsSentTo', { phone: destination })
              : t('auth.forgot.emailSentTo', { email: destination })}
          </p>
        )}
        {result.devCode && (
          <p
            data-testid="dev-code"
            className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-200"
          >
            {t('auth.forgot.devCode', { code: result.devCode })}
          </p>
        )}

        {destination && (
          <div className="w-full max-w-sm rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-600">
            <p>{t('auth.forgot.noCode')}</p>
            <button
              type="button"
              onClick={handleResend}
              disabled={resendCooldown > 0}
              className="mt-1 font-semibold text-neutral-900 hover:underline disabled:opacity-50 disabled:no-underline"
            >
              {resendCooldown > 0
                ? t('auth.forgot.resendIn', { seconds: resendCooldown })
                : t('auth.forgot.resend')}
            </button>
          </div>
        )}

        <div className="mt-2 flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() =>
              navigate(codePath, {
                state: {
                  devCode: result.devCode,
                  phoneNumber: result.phoneNumber,
                  maskedEmail: result.maskedEmail,
                  channel,
                },
              })
            }
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-neutral-900 px-4 text-sm font-semibold text-white hover:bg-neutral-700"
          >
            <MessageSquare size={16} /> {t('auth.forgot.useCode')}
          </button>
          {result.token && (
            <Link
              to={`/reset-password?token=${encodeURIComponent(result.token)}`}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-neutral-200 px-4 text-sm font-semibold text-neutral-900 hover:bg-neutral-50"
            >
              <Link2 size={16} /> {t('auth.forgot.useLink')}
            </Link>
          )}
        </div>

        <p className="mt-2 text-xs text-neutral-500">{t('auth.forgot.demoHint')}</p>
        <Link to="/login" className="text-sm font-medium text-neutral-900 hover:underline">
          {t('auth.forgot.backToLogin')}
        </Link>
      </div>
    )
  }

  // Pantalla 1: pedir el email
  return (
    <div className="flex flex-col gap-6">
      <header className="text-center">
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
          {t('auth.forgot.title')}
        </h1>
        <p className="mt-1 text-sm text-neutral-500">{t('auth.forgot.subtitle')}</p>
      </header>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
        <TextField
          label={t('auth.forgot.email')}
          type="email"
          autoComplete="email"
          placeholder={t('auth.login.emailPlaceholder')}
          leadingIcon={<Mail size={16} />}
          error={errors.email}
          {...register('email')}
        />

        {errors.root?.server && (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 ring-1 ring-rose-200">
            {errors.root.server.message}
          </p>
        )}

        <PrimaryButton loading={isSubmitting}>
          {isSubmitting ? t('auth.forgot.submitting') : t('auth.forgot.submit')}
        </PrimaryButton>
      </form>

      <p className="text-center text-sm text-neutral-500">
        <Link to="/login" className="font-medium text-neutral-900 hover:underline">
          {t('auth.forgot.backToLogin')}
        </Link>
      </p>
    </div>
  )
}
