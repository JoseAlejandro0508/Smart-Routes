// src/components/ui/Unauthorized.tsx
// Pantalla reutilizable para 403: el usuario tiene sesión pero no el rol
// necesario para la sección. Nunca dice "algo falló": explica qué falta.
import { ArrowLeft, ShieldAlert } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../features/auth/AuthProvider'

export interface UnauthorizedProps {
  /** Rol o roles requeridos para acceder a la sección. */
  requiredRoles?: string[]
  /** Ruta a la que llevar el botón de "volver". Default: "/" */
  backTo?: string
}

/** Estado "Sin permisos": explica al usuario por qué no ve el contenido. */
export function Unauthorized({ requiredRoles, backTo = '/' }: UnauthorizedProps) {
  const { user } = useAuth()
  const navigate = useNavigate()

  const rolesLabel = requiredRoles?.length
    ? requiredRoles.map((r) => r.charAt(0).toUpperCase() + r.slice(1)).join(' y ')
    : 'esta sección'

  return (
    <div className="flex flex-col items-center justify-center min-h-[400px] text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-rose-50 text-rose-600">
        <ShieldAlert className="h-8 w-8" />
      </div>
      <h2 className="mt-6 text-xl font-bold tracking-tight text-neutral-900">
        No tienes permiso para ver esta sección
      </h2>
      <p className="mt-2 text-sm text-neutral-600 max-w-sm">
        Tu usuario{" "}
        <span className="font-medium text-neutral-900">{user?.name ?? user?.email ?? '—'}</span>{" "}
        ({user?.role ?? 'sin rol'}) no tiene el rol necesario para acceder a{' '}
        <span className="font-medium text-neutral-900">{rolesLabel}</span>.
      </p>
      <button
        type="button"
        onClick={() => navigate(backTo, { replace: true })}
        className="mt-6 inline-flex items-center gap-2 rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-700"
      >
        <ArrowLeft className="h-4 w-4" /> Volver al inicio
      </button>
    </div>
  )
}
