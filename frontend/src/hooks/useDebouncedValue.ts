// src/hooks/useDebouncedValue.ts
import { useEffect, useState } from 'react'

/**
 * Devuelve `value` retrasado `delay` ms: cada pulsación reinicia el temporizador.
 * Sirve para no lanzar una petición por tecla (validación en tiempo real sin saturar la API).
 */
export function useDebouncedValue<T>(value: T, delay = 400): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])

  return debounced
}
