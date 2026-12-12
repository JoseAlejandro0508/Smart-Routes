// src/pages/auth/TwoFactorPage.tsx
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../features/auth/AuthProvider'
import { getApiErrorMessage } from '../../api/http'
import { authApi, type VerificationChannel } from '../../api/auth.api'
import { useToast } from '../../components/ui/Toast'
import { PrimaryButton } from '../../components/ui/PrimaryButton'

const LENGTH = 6

export function TwoFactorPage() {
  const { t } = useTranslation()
  const { verify2FA } = useAuth()
  const notify = useToast()
  const navigate = useNavigate()
  const location = useLocation()

  // El reto viajó desde el login en el state de navegación.
  const info = location.state as {
    challengeToken?: string
    channel?: VerificationChannel | 'totp'
    email?: string
    phoneNumber?: string
    devCode?: string | null
  } | null
  const challengeToken = info?.challengeToken
  const channel = info?.channel
  const isCode = channel === 'email' || channel === 'sms' || channel === 'local'

  const [digits, setDigits] = useState<string[]>(Array(LENGTH).fill(''))
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)
  const [maskedEmail, setMaskedEmail] = useState(info?.email)
  const [phoneNumber, setPhoneNumber] = useState(info?.phoneNumber)
  // En modo local no se envía nada: el código se muestra aquí para poder probar.
  const [devCode, setDevCode] = useState<string | null>(info?.devCode ?? null)
  const inputsRef = useRef<Array<HTMLInputElement | null>>([])

  // Defensa en profundidad: sin reto no hay nada que verificar.
  // (Alguien escribió la URL a mano → vuelta al login)
  useEffect(() => {
    if (!challengeToken) navigate('/login', { replace: true })
  }, [challengeToken, navigate])

  // Cuenta regresiva del reenvío: 1 tick por segundo hasta llegar a 0
  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = setInterval(() => setResendCooldown((s) => s - 1), 1000)
    return () => clearInterval(timer)
  }, [resendCooldown])

  async function handleResend() {
    if (!challengeToken) return
    try {
      const result = await authApi.resend2FA(challengeToken)
      setDevCode(result?.devCode ?? null)
      setMaskedEmail(result?.email ?? maskedEmail)
      setPhoneNumber(result?.phoneNumber ?? phoneNumber)
      notify(t('auth.twoFactor.resendSent'))
      setResendCooldown(60)
    } catch (err) {
      setError(getApiErrorMessage(err))
    }
  }

  function handleChange(index: number, raw: string) {
    const clean = raw.replace(/\D/g, '') // solo dígitos, siempre
    if (!clean) {
      const next = [...digits]
      next[index] = ''
      setDigits(next)
      return
    }
    if (clean.length === 1) {
      // Escritura normal: guarda y salta a la siguiente celda
      const next = [...digits]
      next[index] = clean
      setDigits(next)
      inputsRef.current[index + 1]?.focus()
    } else {
      // Pegaron el código completo: repártelo desde esta celda
      const next = [...digits]
      clean.split('').forEach((d, offset) => {
        if (index + offset < LENGTH) next[index + offset] = d
      })
      setDigits(next)
      const focusAt = Math.min(index + clean.length, LENGTH - 1)
      inputsRef.current[focusAt]?.focus()
    }
  }

  function handleKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    // Backspace en celda vacía → retrocede borrando la anterior
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      const next = [...digits]
      next[index - 1] = ''
      setDigits(next)
      inputsRef.current[index - 1]?.focus()
      e.preventDefault()
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const code = digits.join('')
    if (!/^\d{6}$/.test(code)) {
      setError(t('auth.validation.codeLength', { count: LENGTH }))
      return
    }
    if (!challengeToken) return
    setError(null)
    setIsLoading(true)
    try {
      await verify2FA(challengeToken, code)
      navigate('/', { replace: true })
    } catch (err) {
      setError(getApiErrorMessage(err)) // p. ej. "Código incorrecto o expirado"
      // Limpieza total para reintentar: celdas vacías y foco al inicio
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
          {t('auth.twoFactor.title')}
        </h1>
        <p className="mt-1 text-sm text-neutral-500">
          {channel === 'sms' && phoneNumber
            ? t('auth.twoFactor.smsSubtitle', { phone: phoneNumber })
            : channel === 'email' && maskedEmail
              ? t('auth.twoFactor.emailSubtitle', { email: maskedEmail })
              : channel === 'local' && maskedEmail
                ? t('auth.twoFactor.localSubtitle', { email: maskedEmail })
                : t('auth.twoFactor.subtitle')}
        </p>
      </header>

      {devCode && (
        <p
          data-testid="dev-code"
          className="rounded-lg bg-amber-50 px-3 py-2 text-center text-sm text-amber-800 ring-1 ring-amber-200"
        >
          {t('auth.twoFactor.devCode', { code: devCode })}
        </p>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex justify-between gap-2">
          {digits.map((digit, i) => (
            <input
              key={i}
              ref={(el) => { inputsRef.current[i] = el }}
              value={digit}
              onChange={(e) => handleChange(i, e.target.value)}
              onKeyDown={(e) => handleKeyDown(i, e)}
              aria-label={t('auth.twoFactor.digitLabel', { index: i + 1 })}
              inputMode="numeric"            // teclado numérico en móvil
              autoComplete="one-time-code"   // el navegador sugiere el código SMS
              maxLength={i === 0 ? LENGTH : 1} // la 1ª celda acepta el pegado completo
              className="h-12 w-11 rounded-lg border border-neutral-200 bg-white text-center text-lg font-semibold text-neutral-900 shadow-sm focus-visible:border-neutral-500 focus-visible:ring-4 focus-visible:ring-neutral-900/5 focus-visible:outline-none"
            />
          ))}
        </div>

        {isCode && (
          <button
            type="button"
            onClick={handleResend}
            disabled={resendCooldown > 0 || isLoading}
            className="self-start text-sm font-medium text-neutral-900 hover:underline disabled:opacity-50 disabled:no-underline"
          >
            {resendCooldown > 0 ? t('auth.twoFactor.resendIn', { seconds: resendCooldown }) : t('auth.twoFactor.resend')}
          </button>
        )}

        {error && (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 ring-1 ring-rose-200">
            {error}
          </p>
        )}

        <PrimaryButton loading={isLoading}>
          {isLoading ? t('auth.twoFactor.submitting') : t('auth.twoFactor.submit')}
        </PrimaryButton>
      </form>

      <p className="text-center text-sm text-neutral-500">
        <Link to="/login" className="font-medium text-neutral-900 hover:underline">
          ← {t('auth.forgot.backToLogin')}
        </Link>
      </p>
    </div>
  )
}
