// Tabla del banco de pedidos con la acción de clasificar los pendientes.
import { useTranslation } from 'react-i18next'
import type { Order } from '../../api/orders.api'
import { PriorityBadge } from './PriorityBadge'
import { STATUS_KEYS, TYPE_KEYS } from './orderLabels'

interface OrdersTableProps {
  orders: Order[]
  locale: string
  canClassify: boolean
  onClassify: (orderId: number) => void
}

export function OrdersTable({
  orders,
  locale,
  canClassify,
  onClassify,
}: OrdersTableProps) {
  const { t } = useTranslation()

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
          <tr>
            <th className="px-4 py-3 font-medium" scope="col">{t('orders.columns.order')}</th>
            <th className="px-4 py-3 font-medium" scope="col">{t('orders.columns.destination')}</th>
            <th className="px-4 py-3 font-medium" scope="col">{t('orders.columns.type')}</th>
            <th className="px-4 py-3 font-medium" scope="col">{t('orders.columns.priority')}</th>
            <th className="px-4 py-3 font-medium" scope="col">{t('orders.columns.status')}</th>
            <th className="px-4 py-3 text-right font-medium" scope="col">{t('orders.columns.deadline')}</th>
            <th className="px-4 py-3 font-medium text-right" scope="col">{t('orders.columns.actions')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100">
          {orders.map((order: Order) => (
            <tr key={order.id} className="list-enter hover:bg-neutral-50">
              <td className="px-4 py-4">
                <p className="font-medium text-neutral-900">#{order.id} · {order.description}</p>
                <p className="mt-1 text-xs text-neutral-500">{order.weightKg} kg · {order.centerName}</p>
              </td>
              <td className="px-4 py-4">
                <p className="text-neutral-700">{order.zoneName}</p>
                <p className="mt-1 text-xs text-neutral-500">{order.address}</p>
              </td>
              <td className="px-4 py-4 text-neutral-600">{t(TYPE_KEYS[order.deliveryType])}</td>
              <td className="px-4 py-4"><PriorityBadge priority={order.priority} /></td>
              <td className="px-4 py-4 text-neutral-600">{t(STATUS_KEYS[order.status])}</td>
              <td className="px-4 py-4 text-right text-neutral-600">
                {new Date(order.deadlineAt).toLocaleString(locale, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </td>
              <td className="px-4 py-4 text-right">
                {order.status === 'Pending' && canClassify && (
                  <button
                    type="button"
                    onClick={() => onClassify(order.id)}
                    className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-50"
                  >
                    {t('orders.classify')}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
