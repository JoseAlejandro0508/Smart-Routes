// Resumen y navegación entre páginas del listado de pedidos.
import { useTranslation } from 'react-i18next'

interface OrdersPaginationProps {
  totalCount: number
  page: number
  totalPages: number
  onPrevious: () => void
  onNext: () => void
}

export function OrdersPagination({ totalCount, page, totalPages, onPrevious, onNext }: OrdersPaginationProps) {
  const { t } = useTranslation()

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 px-4 py-3 text-sm text-neutral-600">
      <span>{t('orders.summary', { count: totalCount, page, total: totalPages })}</span>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={onPrevious}
          className="rounded-lg border border-neutral-200 px-3 py-1.5 disabled:opacity-40"
        >
          {t('orders.previous')}
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={onNext}
          className="rounded-lg border border-neutral-200 px-3 py-1.5 disabled:opacity-40"
        >
          {t('orders.next')}
        </button>
      </div>
    </div>
  )
}
