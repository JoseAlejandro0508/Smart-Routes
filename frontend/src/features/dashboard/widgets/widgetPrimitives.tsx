// Primitivas compartidas por los widgets del inicio: misma tarjeta, enlace,
// esqueleto de carga y estado de error para todos.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'

/** Tarjeta común: mismo borde, padding y jerarquía que el resto del inicio. */
export function WidgetCard({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="card-enter rounded-2xl border border-neutral-200 bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-neutral-900">{title}</h2>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  )
}

export function WidgetLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-1 text-xs font-medium text-neutral-500 transition-colors hover:text-neutral-900"
    >
      {children} <ArrowRight className="h-3 w-3" />
    </Link>
  )
}

export function WidgetSkeleton() {
  return (
    <div className="space-y-2" role="status">
      {[72, 100, 56].map((width) => (
        <div key={width} className="h-4 animate-pulse rounded bg-neutral-100" style={{ width: `${width}%` }} />
      ))}
    </div>
  )
}

export function WidgetError({ message }: { message: string }) {
  return <p className="text-sm text-rose-600">{message}</p>
}
