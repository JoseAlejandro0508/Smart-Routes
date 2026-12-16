// src/features/music/MusicPlayer.tsx
// Control flotante de la música de fondo (solo en la zona privada).
// Responsive: en móvil es un botón redondo de silencio; desde sm crece a
// una píldora con pista, anterior/siguiente y volumen.
import { useTranslation } from 'react-i18next'
import { Music, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { useMusic } from './MusicProvider'

function Equalizer() {
  return (
    <span className="flex h-4 items-end gap-[3px]" aria-hidden="true">
      {[0, 1, 2].map((bar) => (
        <span
          key={bar}
          className="music-eq__bar w-[3px] rounded-full bg-current"
          style={{ animationDelay: `${bar * 160}ms` }}
        />
      ))}
    </span>
  )
}

/** Reproductor flotante de música; no se muestra sin sesión ni sin pistas. */
export function MusicPlayer() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { current, isPlaying, muted, volume, toggleMute, next, previous, setVolume } = useMusic()

  if (!user || !current) return null

  const playing = isPlaying && !muted

  return (
    <div className="fixed bottom-4 right-4 z-40 flex items-center gap-1 rounded-full border border-neutral-200 bg-white/70 p-1.5 text-neutral-700 shadow-[0_20px_50px_-30px_rgba(15,23,42,0.45)] backdrop-blur-xl backdrop-saturate-150 sm:gap-2 sm:p-2 dark:border-white/10 dark:bg-neutral-900/70 dark:text-neutral-200">
      <button
        type="button"
        onClick={previous}
        aria-label={t('music.previous')}
        title={t('music.previous')}
        className="press-3d hidden h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/60 hover:text-neutral-900 sm:flex dark:hover:bg-white/10 dark:hover:text-white"
      >
        <SkipBack className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={toggleMute}
        aria-label={muted ? t('music.unmute') : t('music.mute')}
        aria-pressed={!muted}
        title={muted ? t('music.unmute') : t('music.mute')}
        className="press-3d flex h-11 w-11 items-center justify-center rounded-full bg-neutral-900 text-white transition-colors hover:bg-neutral-700 sm:h-9 sm:w-9 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
      >
        {playing ? (
          <Equalizer />
        ) : muted ? (
          <VolumeX className="h-4 w-4" />
        ) : (
          <Volume2 className="h-4 w-4" />
        )}
      </button>

      <button
        type="button"
        onClick={next}
        aria-label={t('music.next')}
        title={t('music.next')}
        className="press-3d hidden h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/60 hover:text-neutral-900 sm:flex dark:hover:bg-white/10 dark:hover:text-white"
      >
        <SkipForward className="h-4 w-4" />
      </button>

      <div className="hidden min-w-0 max-w-[11rem] pr-1 sm:block">
        <p className="flex items-center gap-1.5 truncate text-xs font-medium">
          <Music className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" />
          <span className="truncate">{current.title}</span>
        </p>
        {current.artist && (
          <p className="truncate text-[10px] opacity-60">{current.artist}</p>
        )}
      </div>

      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={volume}
        onChange={(event) => setVolume(Number(event.target.value))}
        aria-label={t('music.volume')}
        title={t('music.volume')}
        className="hidden h-1 w-20 cursor-pointer accent-neutral-900 md:block dark:accent-white"
      />
    </div>
  )
}
