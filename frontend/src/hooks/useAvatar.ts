// src/hooks/useAvatar.ts
// Fuente única de la foto de perfil (localStorage) con aviso entre componentes:
// al cambiarla en /perfil, el avatar del header se actualiza sin recargar.
import { useCallback, useEffect, useState } from 'react'

export const AVATAR_KEY = 'smart-routes.avatar'
const AVATAR_EVENT = 'smart-routes:avatar-changed'

function readAvatar(): string | null {
  return localStorage.getItem(AVATAR_KEY)
}

/** Lee y escribe la foto de perfil, sincronizada entre componentes y pestañas. */
export function useAvatar() {
  const [avatar, setAvatarState] = useState<string | null>(readAvatar)

  useEffect(() => {
    const sync = () => setAvatarState(readAvatar())
    window.addEventListener(AVATAR_EVENT, sync)
    window.addEventListener('storage', sync) // cambios desde otra pestaña
    return () => {
      window.removeEventListener(AVATAR_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const setAvatar = useCallback((value: string | null) => {
    if (value) localStorage.setItem(AVATAR_KEY, value)
    else localStorage.removeItem(AVATAR_KEY)
    // localStorage no notifica a la misma pestaña: avisamos a mano.
    window.dispatchEvent(new Event(AVATAR_EVENT))
  }, [])

  return { avatar, setAvatar }
}
