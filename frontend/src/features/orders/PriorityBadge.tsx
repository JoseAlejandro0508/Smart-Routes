// Insignia de prioridad de un pedido con el color de cada nivel.
import { useTranslation } from 'react-i18next'
import type { OrderPriority } from '../../api/orders.api'
import { PRIORITY_KEYS } from './orderLabels'

export function PriorityBadge({ priority }: { priority: OrderPriority }) {
  const { t } = useTranslation()
  const tone =
    priority === 'Urgent'
      ? 'bg-rose-50 text-rose-700'
      : priority === 'Medium'
        ? 'bg-amber-50 text-amber-700'
        : 'bg-neutral-100 text-neutral-600'
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${tone}`}>{t(PRIORITY_KEYS[priority])}</span>
}
