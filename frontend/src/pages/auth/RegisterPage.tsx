// src/pages/auth/RegisterPage.tsx
import { useMemo, useState } from 'react'
import { isAxiosError } from 'axios'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { Check, Eye, EyeOff, Loader2, Lock, Mail, Phone, User, X } from 'lucide-react'
import { createRegisterSchema, isValidEmail, type RegisterValues } from '../../features/auth/schemas'
import { authApi } from '../../api/auth.api'
import { applyApiErrors, getApiErrorMessage } from '../../api/http'
import { TextField } from '../../components/ui/TextField'
import { PrimaryButton } from '../../components/ui/PrimaryButton'
import { PasswordStrength } from '../../components/auth/PasswordStrength'
import { useToast } from '../../components/ui/Toast'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'

export function RegisterPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const notify = useToast()
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)

  const schema = useMemo(() => createRegisterSchema(t), [t])
  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      email: '',
      phoneNumber: '',
      password: '',
      confirmPassword: '',
      acceptTerms: false,
    },
  })

  // watch(): lectura REACTIVA de un campo que sigue siendo no controlado.
  const password = watch('password')
  const email = watch('email')

  // El correo se consulta 400 ms después de la última tecla, y solo si ya es válido.
  const debouncedEmail = useDebouncedValue(email.trim(), 400)
  const emailLookup = useQuery({
    queryKey: ['email-available', debouncedEmail],
    queryFn: () => authApi.emailAvailable(debouncedEmail),
    enabled: isValidEmail(debouncedEmail),
    retry: false,
    staleTime: 30 * 1000,
  })

  type EmailStatus = 'checking' | 'available' | 'taken' | null
  let emailStatus: EmailStatus = null
  if (isValidEmail(debouncedEmail)) {
    if (emailLookup.isFetching) emailStatus = 'checking'
    else if (emailLookup.data === false) emailStatus = 'taken'
    else if (emailLookup.data === true) emailStatus = 'available'
  }

  async function onSubmit(values: RegisterValues) {
    // La consulta en vivo también bloquea el envío: evitamos un 409 innecesario.
    if (emailStatus === 'taken') {
      setError(
        'email',
        { type: 'server', message: t('auth.register.emailTaken') },
        { shouldFocus: true },
      )
      return
    }

    try {
      // Solo los campos del CONTRATO: confirmPassword y acceptTerms
      // son reglas de UI, el servidor no los espera
      const result = await authApi.register({
        name: values.name,
        email: values.email,
        password: values.password,
        phoneNumber: values.phoneNumber.trim() || undefined,
      })

      notify(t('auth.register.codeSent'))

      // La cuenta queda pendiente hasta confirmar el código enviado por correo o SMS.
      // El correo va también en la URL para que una recarga no cierre la pantalla.
      navigate(`/verify-account?email=${encodeURIComponent(values.email)}`, {
        replace: true,
        state: {
          email: values.email,
          maskedEmail: result.email,
          phoneNumber: result.phoneNumber ?? undefined,
          channel: result.verificationChannel,
          devCode: result.devCode ?? undefined,
        },
      })
    } catch (err) {
      const applied = applyApiErrors(err, setError, {
        fields: ['name', 'email', 'phoneNumber', 'password'],
        skipRoot: true,
      })
      if (!applied) {
        // 409 = correo ya registrado → error de CAMPO, con foco automático
        if (isAxiosError(err) && err.response?.status === 409) {
          setError(
            'email',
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
    <div className="flex flex-col gap-6">
      <header className="text-center">
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
          {t('auth.register.title')}
        </h1>
        <p className="mt-1 text-sm text-neutral-500">{t('auth.register.subtitle')}</p>
      </header>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
        <TextField
          label={t('auth.register.name')}
          autoComplete="name"
          placeholder={t('auth.register.namePlaceholder')}
          leadingIcon={<User size={16} />}
          error={errors.name}
          {...register('name')}
        />

        <TextField
          label={t('auth.register.email')}
          type="email"
          autoComplete="email"
          placeholder={t('auth.login.emailPlaceholder')}
          leadingIcon={<Mail size={16} />}
          error={errors.email}
          hint={
            emailStatus === 'checking'
              ? t('auth.register.emailChecking')
              : emailStatus === 'taken'
                ? t('auth.register.emailTaken')
                : emailStatus === 'available'
                  ? t('auth.register.emailAvailable')
                  : undefined
          }
          hintTone={
            emailStatus === 'taken' ? 'error' : emailStatus === 'available' ? 'success' : 'neutral'
          }
          trailing={
            emailStatus === 'checking' ? (
              <Loader2 size={16} className="animate-spin text-neutral-500" aria-hidden="true" />
            ) : emailStatus === 'taken' ? (
              <X size={16} className="text-rose-500" aria-hidden="true" />
            ) : emailStatus === 'available' ? (
              <Check size={16} className="text-emerald-600" aria-hidden="true" />
            ) : undefined
          }
          {...register('email')}
        />

        <TextField
          label={t('auth.register.phone')}
          type="tel"
          autoComplete="tel"
          placeholder={t('auth.register.phonePlaceholder')}
          leadingIcon={<Phone size={16} />}
          hint={t('auth.register.phoneHint')}
          error={errors.phoneNumber}
          {...register('phoneNumber')}
        />

        <div className="flex flex-col gap-2">
          {/* autoComplete="new-password": el gestor de claves OFRECE generarla */}
          <TextField
            label={t('auth.register.password')}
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
                className="grid size-8 place-items-center rounded-md text-neutral-500 transition-colors hover:text-neutral-700"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            }
            {...register('password')}
          />
          <PasswordStrength password={password} />
        </div>

        {/* El error del superRefine (contraseñas que no coinciden) cae aquí */}
        <TextField
          label={t('auth.register.confirmPassword')}
          type={showConfirm ? 'text' : 'password'}
          autoComplete="new-password"
          placeholder="••••••••"
          leadingIcon={<Lock size={16} />}
          error={errors.confirmPassword}
          trailing={
            <button
              type="button"
              onClick={() => setShowConfirm((v) => !v)}
              aria-label={showConfirm ? t('auth.login.hidePassword') : t('auth.login.showPassword')}
              className="grid size-8 place-items-center rounded-md text-neutral-500 transition-colors hover:text-neutral-700"
            >
              {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          }
          {...register('confirmPassword')}
        />

        <div className="flex flex-col gap-1">
          <label className="flex items-start gap-2 text-sm text-neutral-600">
            <input
              type="checkbox"
              className="mt-1 size-4 rounded border-neutral-300 accent-neutral-900"
              {...register('acceptTerms')}
            />
            <span>{t('auth.register.acceptTerms')}</span>
          </label>
          {errors.acceptTerms && (
            <p role="alert" className="text-xs text-rose-600">
              {errors.acceptTerms.message}
            </p>
          )}
        </div>

        {errors.root?.server && (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 ring-1 ring-rose-200">
            {errors.root.server.message}
          </p>
        )}

        <PrimaryButton loading={isSubmitting}>
          {isSubmitting ? t('auth.register.submitting') : t('auth.register.submit')}
        </PrimaryButton>
      </form>

      <p className="text-center text-sm text-neutral-500">
        {t('auth.register.haveAccount')}{' '}
        <Link to="/login" className="font-medium text-neutral-900 hover:underline">
          {t('auth.register.login')}
        </Link>
      </p>
    </div>
  )
}
