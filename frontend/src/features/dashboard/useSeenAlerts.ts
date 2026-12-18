// src/features/dashboard/useSeenAlerts.ts
// Alertas del inicio ya vistas por el usuario. Se guarda cuántas vio de cada
// tipo (no un simple booleano): si el backend reporta más adelante un número
// mayor, la campana vuelve a mostrar solo la diferencia.
import { useCallback, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'

const SEEN_KEY = 'smart-routes.dashboard-alerts-seen'

type Seen = Record<string, number>

function read(userId?: string): Seen {
  try {
    const raw = localStorage.getItem(userId ? `${SEEN_KEY}:${userId}` : SEEN_KEY)
    return raw ? (JSON.parse(raw) as Seen) : {}
  } catch {
    return {}
  }
}

/** Devuelve lo pendiente de cada alerta y la acción para marcarla como vista. */
export function useSeenAlerts() {
  const { user } = useAuth()
  const userId = user?.id
  const storageKey = userId ? `${SEEN_KEY}:${userId}` : SEEN_KEY
  const [stored, setStored] = useState<{ userId?: string; seen: Seen }>(() => ({
    userId,
    seen: read(userId),
  }))

  // Si cambia el usuario se relee su estado en el mismo render, sin efectos.
  const seen = stored.userId === userId ? stored.seen : read(userId)

  const unseen = useCallback(
    (key: string, count: number) => Math.max(0, count - (seen[key] ?? 0)),
    [seen],
  )

  const markSeen = useCallback(
    (key: string, count: number) => {
      setStored((current) => {
        const base = current.userId === userId ? current.seen : read(userId)
        const next = { ...base, [key]: Math.max(base[key] ?? 0, count) }
        localStorage.setItem(storageKey, JSON.stringify(next))
        return { userId, seen: next }
      })
    },
    [storageKey, userId],
  )

  return { unseen, markSeen }
}
