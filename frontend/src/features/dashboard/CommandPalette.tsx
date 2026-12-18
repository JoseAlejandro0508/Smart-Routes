// src/features/dashboard/CommandPalette.tsx
// Buscador global del inicio (Ctrl+K): filtra las secciones que el rol puede
// abrir y, si escribes un número, ofrece saltar al pedido o la ruta con ese id.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Search, X } from 'lucide-react'
import { NAV_ITEMS } from '../../components/layout/navConfig'
import { useAuth } from '../auth/AuthProvider'

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0)
    return () => window.clearTimeout(timer)
  }, [open])

  const results = useMemo(() => {
    if (!open) return []

    const normalized = query.trim().toLowerCase()
    const sections = [
      ...NAV_ITEMS.filter(
        (item) => item.to !== '/' && (!user || item.roles.includes(user.role)),
      ).map((item) => ({ key: `nav-${item.to}`, to: item.to, label: t(item.labelKey) })),
      { key: 'profile', to: '/perfil', label: t('shell.myProfile') },
    ]
    const filtered = normalized
      ? sections.filter((item) => item.label.toLowerCase().includes(normalized))
      : sections

    // Atajo numérico: "#123" o "123" salta al pedido (coordinador) y a la ruta.
    const numeric = /^#?(\d+)$/.exec(normalized)
    const jumps = numeric
      ? [
          ...(user?.role === 'LogisticsCoordinator'
            ? [
                {
                  key: 'order-jump',
                  to: '/pedidos',
                  label: t('dashboard.insights.search.order', { id: numeric[1] }),
                },
              ]
            : []),
          { key: 'route-jump', to: '/rutas', label: t('dashboard.insights.search.route', { id: numeric[1] }) },
        ]
      : []

    return [...jumps, ...filtered].slice(0, 8)
  }, [open, query, t, user])

  if (!open) return null

  function close() {
    setQuery('')
    onClose()
  }

  function go(to: string) {
    navigate(to)
    close()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-neutral-950/40 p-4 pt-[15vh] backdrop-blur-sm"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('dashboard.insights.search.title')}
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl"
      >
        <div className="flex items-center gap-2 border-b border-neutral-100 px-4">
          <Search className="h-4 w-4 text-neutral-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') close()
              if (event.key === 'Enter' && results[0]) go(results[0].to)
            }}
            placeholder={t('dashboard.insights.search.placeholder')}
            aria-label={t('dashboard.insights.search.placeholder')}
            className="h-12 flex-1 bg-transparent text-sm text-neutral-900 outline-none placeholder:text-neutral-400"
          />
          <button
            type="button"
            onClick={close}
            aria-label={t('dashboard.insights.search.close')}
            className="rounded-lg p-1 text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {results.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-neutral-500">
            {t('dashboard.insights.search.empty')}
          </p>
        ) : (
          <ul className="max-h-80 overflow-y-auto p-2">
            {results.map((result) => (
              <li key={result.key}>
                <button
                  type="button"
                  onClick={() => go(result.to)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm text-neutral-800 transition-colors hover:bg-neutral-50"
                >
                  {result.label}
                  <span className="text-[10px] uppercase tracking-wide text-neutral-400">
                    {t('dashboard.insights.search.go')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
