import { RefreshCw } from 'lucide-react'

export interface QueryErrorStateProps {
  message: string
  onRetry: () => void
}

export function QueryErrorState({ message, onRetry }: QueryErrorStateProps) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-center gap-3 p-8 text-center">
      <p className="text-sm text-rose-700">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="press-3d inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        <RefreshCw className="h-3.5 w-3.5" /> Reintentar
      </button>
    </div>
  )
}