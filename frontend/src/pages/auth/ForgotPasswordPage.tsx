// src/pages/auth/ForgotPasswordPage.tsx
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Mail, MailCheck } from 'lucide-react'
import { createForgotSchema, type ForgotValues } from '../../features/auth/schemas'
import { authApi } from '../../api/auth.api'
import { applyApiErrors } from '../../api/http'
import { TextField } from '../../components/ui/TextField'
import { PrimaryButton } from '../../components/ui/PrimaryButton'

export function ForgotPasswordPage() {
  const { t } = useTranslation()
  const [sentTo, setSentTo] = useState<string | null>(null)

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
      await authApi.forgot(values.email)
      // Confirmación genérica SIEMPRE, exista o no el correo
      // (si dijéramos "ese correo no existe", filtraríamos la db)
      setSentTo(values.email)
    } catch (err) {
      applyApiErrors(err, setError, { fields: ['email'] })
    }
  }

  // Pantalla 2: confirmación
  if (sentTo) {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="grid size-14 place-items-center rounded-full bg-emerald-100 text-emerald-600">
          <MailCheck size={28} />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
          {t('auth.forgot.checkTitle')}
        </h1>
        <p className="text-sm text-neutral-500">
          {t('auth.forgot.checkBody', { email: sentTo })}
        </p>
        <p className="text-xs text-neutral-400">{t('auth.forgot.demoHint')}</p>
        <Link
          to="/login"
          className="mt-2 text-sm font-medium text-neutral-900 hover:underline"
        >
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
