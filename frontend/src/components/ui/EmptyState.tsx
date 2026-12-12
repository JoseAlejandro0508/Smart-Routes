// src/components/ui/EmptyState.tsx
import type { ComponentType } from 'react'

export function EmptyState({
  icon: Icon,
  titulo,
  descripcion,
  chip,
}: {
  icon: ComponentType<{ className?: string }>
  titulo: string
  descripcion: string
  chip?: string
}) {
  return (
    <div role="status" aria-live="polite" className="card-enter flex flex-col items-center justify-center px-6 py-10 text-center">
      <div className="lift-3d flex h-11 w-11 items-center justify-center rounded-lg bg-neutral-100">
        <Icon className="h-5 w-5 text-neutral-500" />
      </div>
      <h2 className="mt-3 text-base font-semibold text-neutral-900">{titulo}</h2>
      <p className="mt-1 max-w-md text-sm leading-relaxed text-neutral-500">{descripcion}</p>
      {chip && (
        <span className="mt-3 text-xs font-medium text-neutral-500">
          {chip}
        </span>
      )}
    </div>
  )
}
