// src/components/auth/PasswordStrength.tsx
import { useTranslation } from 'react-i18next'
import { passwordChecks } from '../../features/auth/schemas'

const BAR_COLORS = ['bg-neutral-300', 'bg-rose-500', 'bg-orange-500', 'bg-yellow-400', 'bg-emerald-500']
const CHECK_KEYS = ['minLength', 'hasUppercase', 'hasNumber', 'hasSymbol'] as const

export function PasswordStrength({ password }: { password: string }) {
  const { t } = useTranslation()
  const checks = passwordChecks(password)
  const score = Object.values(checks).filter(Boolean).length // 0..4

  return (
    <div className="flex flex-col gap-2 text-xs text-neutral-500">
      <div className="flex gap-1">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`h-1 flex-1 rounded-full ${i < score ? BAR_COLORS[score] : 'bg-neutral-200'}`} />
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-1">
        {CHECK_KEYS.map((key) => (
          <li key={key} className={checks[key] ? 'text-emerald-700' : ''}>
            {checks[key] ? '✓' : '○'} {t(`auth.passwordChecks.${key}`)}
          </li>
        ))}
      </ul>
    </div>
  )
}
