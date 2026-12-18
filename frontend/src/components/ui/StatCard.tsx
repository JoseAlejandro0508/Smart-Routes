// src/components/ui/StatCard.tsx
// Tarjeta de estadística reutilizable (KPIs del inicio, resumen del reparto…):
// superficie neutra + halos de color por tono, icono con gradiente, barra
// inferior de acento y animaciones de entrada/hover definidas en index.css.
import type { ComponentType } from 'react'

/** Tonos disponibles; cada uno define halos y gradientes propios. */
export type StatTone = 'blue' | 'amber' | 'rose' | 'emerald' | 'violet'

const TONE_CHIP: Record<StatTone, string> = {
  blue: 'from-blue-500 to-indigo-500 shadow-blue-500/30',
  amber: 'from-amber-500 to-orange-500 shadow-amber-500/30',
  rose: 'from-rose-500 to-pink-500 shadow-rose-500/30',
  emerald: 'from-emerald-500 to-teal-500 shadow-emerald-500/30',
  violet: 'from-violet-500 to-fuchsia-500 shadow-violet-500/30',
}

const TONE_BAR: Record<StatTone, string> = {
  blue: 'from-blue-500 via-indigo-500 to-blue-400',
  amber: 'from-amber-500 via-orange-500 to-amber-400',
  rose: 'from-rose-500 via-pink-500 to-rose-400',
  emerald: 'from-emerald-500 via-teal-500 to-emerald-400',
  violet: 'from-violet-500 via-fuchsia-500 to-violet-400',
}

export interface StatCardProps {
  /** Texto que describe la métrica. */
  label: string
  /** Valor ya formateado (número, porcentaje…). */
  value?: string | number | null
  /** Icono lucide de la métrica. */
  icon: ComponentType<{ className?: string }>
  /** Color de la tarjeta. */
  tone: StatTone
  /** Mensaje neutral cuando todavía no hay dato (p. ej. backend pendiente). */
  empty?: string
  /** Mensaje de error; tiene prioridad sobre `empty`. */
  error?: string
  /** Muestra el esqueleto de carga en lugar del valor. */
  loading?: boolean
  /** Retraso de la animación de entrada, para escalonar varias tarjetas. */
  delay?: number
}

export function StatCard({
  label,
  value,
  icon: Icon,
  tone,
  empty,
  error,
  loading = false,
  delay = 0,
}: StatCardProps) {
  return (
    <article
      className={`stat-card stat-card--${tone} card-enter rounded-2xl border border-neutral-200 bg-white p-5`}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-neutral-500">{label}</p>
          {loading ? (
            <div className="mt-4 h-9 w-20 animate-pulse rounded-lg bg-neutral-100" />
          ) : error ? (
            <p className="mt-4 text-sm text-rose-600">{error}</p>
          ) : value !== undefined && value !== null ? (
            <p className="stat-card__value mt-3 text-3xl font-semibold tracking-tight text-neutral-900">
              {value}
            </p>
          ) : (
            <p className="mt-4 text-sm text-neutral-500">{empty}</p>
          )}
        </div>
        <span
          className={`stat-card__icon flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-lg ring-1 ring-white/25 ${TONE_CHIP[tone]}`}
        >
          <Icon className="h-5 w-5" />
        </span>
      </div>
      <span
        aria-hidden="true"
        className={`stat-card__bar absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r ${TONE_BAR[tone]}`}
      />
    </article>
  )
}
