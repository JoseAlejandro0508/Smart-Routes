// src/pages/auth/VerifyAccountPage.tsx
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { authApi, type VerificationChannel } from '../../api/auth.api'
import { getApiErrorMessage } from '../../api/http'
import { PrimaryButton } from '../../components/ui/PrimaryButton'
import { useToast } from '../../components/ui/Toast'

const LENGTH = 6

interface VerifyAccountState {
  email?: string
  maskedEmail?: string
  phoneNumber?: string
  channel?: VerificationChannel
  devCode?: string
}

export function VerifyAccountPage() {
  const { t } = useTranslation()
  const notify = useToast()
  const navigate = useNavigate()
  const location = useLocation()

  // El correo, el teléfono y (sin proveedor real) el código viajaron desde el registro.
  const state = (location.state as VerifyAccountState | null) ?? {}
  const [searchParams] = useSearchParams()
  // El correo viaja también en la URL: al recargar (p. ej. al volver de mirar el
  // código en el correo) el formulario sigue ahí en vez de mandarte a /register.
  const email = searchParams.get('email') ?? state.email

  const [digits, setDigits] = useState<string[]>(Array(LENGTH).fill(''))
  const [devCode, setDevCode] = useState(state.devCode)
  const [maskedEmail, setMaskedEmail] = useState(state.maskedEmail ?? email)
  const [phoneNumber, setPhoneNumber] = useState(state.phoneNumber)
  const isSms = state.channel === 'sms'
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)
  const inputsRef = useRef<Array<HTMLInputElement | null>>([])

  // Sin correo no hay nada que verificar (URL escrita a mano).
  useEffect(() => {
    if (!email) navigate('/register', { replace: true })
  }, [email, navigate])

  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = setInterval(() => setResendCooldown((seconds) => seconds - 1), 1000)
    return () => clearInterval(timer)
  }, [resendCooldown])

  async function handleResend() {
    if (!email) return
    try {
      const result = await authApi.resendVerificationCode(email)
      setDevCode(result.devCode ?? undefined)
      setMaskedEmail(result.email ?? maskedEmail)
      setPhoneNumber(result.phoneNumber ?? undefined)
      setError(null)
      notify(t('auth.verifyAccount.resendSent'))
      setResendCooldown(60)
    } catch (err) {
      setError(getApiErrorMessage(err))
    }
  }

  function handleChange(index: number, raw: string) {
    const clean = raw.replace(/\D/g, '')
    if (!clean) {
      const next = [...digits]
      next[index] = ''
      setDigits(next)
      return
    }

    if (clean.length === 1) {
      const next = [...digits]
      next[index] = clean
      setDigits(next)
      inputsRef.current[index + 1]?.focus()
      return
    }

    // Pegaron el código completo: repártelo desde esta celda.
    const next = [...digits]
    clean.split('').forEach((digit, offset) => {
      if (index + offset < LENGTH) next[index + offset] = digit
    })
    setDigits(next)
    inputsRef.current[Math.min(index + clean.length, LENGTH - 1)]?.focus()
  }

  function handleKeyDown(index: number, event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      const next = [...digits]
      next[index - 1] = ''
      setDigits(next)
      inputsRef.current[index - 1]?.focus()
      event.preventDefault()
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const code = digits.join('')
    if (!/^\d{6}$/.test(code)) {
      setError(t('auth.validation.codeLength', { count: LENGTH }))
      return
    }
    if (!email) return

    setError(null)
    setIsLoading(true)
    try {
      await authApi.verifyAccount(email, code)
      notify(t('auth.verifyAccount.success'))
      navigate('/login', { replace: true, state: { verifiedEmail: email } })
    } catch (err) {
      setError(getApiErrorMessage(err))
      setDigits(Array(LENGTH).fill(''))
      inputsRef.current[0]?.focus()
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="text-center">
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
          {t('auth.verifyAccount.title')}
        </h1>
        <p className="mt-1 text-sm text-neutral-500">
          {isSms && phoneNumber
            ? t('auth.verifyAccount.smsSubtitle', { phone: phoneNumber })
            : t('auth.verifyAccount.emailSubtitle', { email: maskedEmail ?? email })}
        </p>
      </header>

      {devCode && (
        <p
          data-testid="dev-code"
          className="rounded-lg bg-amber-50 px-3 py-2 text-center text-sm text-amber-800 ring-1 ring-amber-200"
        >
          {t('auth.verifyAccount.devHint', { code: devCode })}
        </p>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex justify-between gap-2">
          {digits.map((digit, index) => (
            <input
              key={index}
              ref={(element) => { inputsRef.current[index] = element }}
              value={digit}
              onChange={(event) => handleChange(index, event.target.value)}
              onKeyDown={(event) => handleKeyDown(index, event)}
              aria-label={t('auth.twoFactor.digitLabel', { index: index + 1 })}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={index === 0 ? LENGTH : 1}
              className="h-12 w-11 rounded-lg border border-neutral-200 bg-white text-center text-lg font-semibold text-neutral-900 shadow-sm focus-visible:border-neutral-500 focus-visible:ring-4 focus-visible:ring-neutral-900/5 focus-visible:outline-none"
            />
          ))}
        </div>

        <button
          type="button"
          onClick={handleResend}
          disabled={resendCooldown > 0 || isLoading}
          className="self-start text-sm font-medium text-neutral-900 hover:underline disabled:opacity-50 disabled:no-underline"
        >
          {resendCooldown > 0
            ? t('auth.verifyAccount.resendIn', { seconds: resendCooldown })
            : t('auth.verifyAccount.resend')}
        </button>

        {error && (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 ring-1 ring-rose-200">
            {error}
          </p>
        )}

        <PrimaryButton loading={isLoading}>
          {isLoading ? t('auth.verifyAccount.submitting') : t('auth.verifyAccount.submit')}
        </PrimaryButton>
      </form>

      <p className="text-center text-sm text-neutral-500">
        <Link to="/login" className="font-medium text-neutral-900 hover:underline">
          {t('auth.verifyAccount.backToLogin')}
        </Link>
      </p>
    </div>
  )
}
