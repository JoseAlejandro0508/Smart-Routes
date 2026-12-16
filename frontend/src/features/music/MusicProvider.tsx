// src/features/music/MusicProvider.tsx
// Música de fondo de la zona privada: suena al iniciar sesión y se calla
// con un botón. Las pistas NO viven en el repo: se leen de la nube
// (public/music/playlist.json o VITE_MUSIC_PLAYLIST_URL).
//  - Los navegadores bloquean el autoplay con sonido: si play() falla,
//    se arranca en el primer gesto del usuario (clic o tecla).
//  - El silencio y el volumen se recuerdan en localStorage.
//  - Al cerrar sesión la música se detiene.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { useAuth } from '../auth/AuthProvider'

export interface Track {
  title: string
  artist?: string
  src: string
}

interface MusicContextValue {
  tracks: Track[]
  current: Track | null
  isPlaying: boolean
  muted: boolean
  volume: number
  toggleMute: () => void
  next: () => void
  previous: () => void
  setVolume: (volume: number) => void
}

const MUTED_KEY = 'smart-routes.music-muted'
const VOLUME_KEY = 'smart-routes.music-volume'
const DEFAULT_PLAYLIST_URL = '/music/playlist.json'

const MusicContext = createContext<MusicContextValue | null>(null)

function readTracks(data: unknown): Track[] {
  if (!data || typeof data !== 'object' || !Array.isArray((data as { tracks?: unknown }).tracks)) {
    return []
  }
  return (data as { tracks: unknown[] }).tracks.flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const { title, artist, src } = item as Record<string, unknown>
    if (typeof src !== 'string' || !src) return []
    return [{
      title: typeof title === 'string' && title ? title : src,
      artist: typeof artist === 'string' ? artist : undefined,
      src,
    }]
  })
}

/** Proveedor de la música de fondo; debe usarse dentro de `AuthProvider`. */
export function MusicProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()

  const [tracks, setTracks] = useState<Track[]>([])
  const [index, setIndex] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [muted, setMuted] = useState(() => localStorage.getItem(MUTED_KEY) === '1')
  const [volume, setVolumeState] = useState(() => {
    const saved = Number(localStorage.getItem(VOLUME_KEY))
    return Number.isFinite(saved) && saved >= 0 && saved <= 1 ? saved : 0.35
  })

  // Un único elemento de audio durante toda la vida del proveedor.
  const [audio] = useState<HTMLAudioElement | null>(() =>
    typeof Audio !== 'undefined' ? new Audio() : null,
  )

  const current = tracks.length > 0 ? tracks[Math.min(index, tracks.length - 1)] : null

  // Lista de reproducción desde la nube (runtime, sin recompilar la app).
  useEffect(() => {
    let cancelled = false
    const url = (import.meta.env.VITE_MUSIC_PLAYLIST_URL as string | undefined) ?? DEFAULT_PLAYLIST_URL

    fetch(url, { cache: 'no-cache' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: unknown) => {
        if (!cancelled) setTracks(readTracks(data))
      })
      .catch(() => {
        // Sin lista o sin red: simplemente no hay música.
      })

    return () => {
      cancelled = true
    }
  }, [])

  // Al cerrar sesión se detiene y olvida la posición.
  useEffect(() => {
    if (user) return
    audio?.pause()
    setIsPlaying(false)
    setIndex(0)
  }, [user, audio])

  const play = useCallback(async () => {
    if (!audio || !current || muted) return
    audio.volume = volume
    try {
      await audio.play()
      setIsPlaying(true)
    } catch {
      // Autoplay bloqueado: el gesto del usuario lo resolverá.
      setIsPlaying(false)
    }
  }, [audio, current, muted, volume])

  // Cambio de pista: carga la fuente y reproduce si hay sesión y no está en silencio.
  useEffect(() => {
    if (!audio || !current || !user) return

    if (audio.src !== new URL(current.src, window.location.href).href) {
      audio.src = current.src
    }
    if (!muted) void play()
  }, [audio, current, user, muted, play])

  // Fallback de autoplay: primer gesto del usuario.
  useEffect(() => {
    if (!user || muted || !current || isPlaying) return

    const onGesture = () => void play()
    window.addEventListener('pointerdown', onGesture, { once: true })
    window.addEventListener('keydown', onGesture, { once: true })
    return () => {
      window.removeEventListener('pointerdown', onGesture)
      window.removeEventListener('keydown', onGesture)
    }
  }, [user, muted, current, isPlaying, play])

  // Reproducción continua: al terminar una pista pasa a la siguiente.
  useEffect(() => {
    if (!audio || tracks.length === 0) return

    const onEnded = () => setIndex((actual) => (actual + 1) % tracks.length)
    audio.addEventListener('ended', onEnded)
    return () => audio.removeEventListener('ended', onEnded)
  }, [audio, tracks.length])

  // El volumen se refleja en el elemento de audio y se persiste.
  useEffect(() => {
    if (audio) audio.volume = volume
    localStorage.setItem(VOLUME_KEY, String(volume))
  }, [audio, volume])

  const toggleMute = useCallback(() => {
    const next = !muted
    setMuted(next)
    localStorage.setItem(MUTED_KEY, next ? '1' : '0')

    if (!audio) return
    if (next) {
      audio.pause()
      setIsPlaying(false)
    } else {
      void play()
    }
  }, [audio, muted, play])

  const next = useCallback(() => {
    if (tracks.length === 0) return
    setIndex((actual) => (actual + 1) % tracks.length)
  }, [audio, tracks.length])

  const previous = useCallback(() => {
    if (tracks.length === 0) return
    setIndex((actual) => (actual - 1 + tracks.length) % tracks.length)
  }, [audio, tracks.length])

  const setVolume = useCallback((value: number) => {
    setVolumeState(Math.min(1, Math.max(0, value)))
  }, [])

  const value = useMemo(
    () => ({
      tracks,
      current,
      isPlaying,
      muted,
      volume,
      toggleMute,
      next,
      previous,
      setVolume,
    }),
    [tracks, current, isPlaying, muted, volume, toggleMute, next, previous, setVolume],
  )

  return <MusicContext.Provider value={value}>{children}</MusicContext.Provider>
}

/** Hook de acceso a la música de fondo; debe usarse dentro de `MusicProvider`. */
export function useMusic(): MusicContextValue {
  const ctx = useContext(MusicContext)
  if (!ctx) throw new Error('useMusic debe usarse dentro de <MusicProvider>')
  return ctx
}
