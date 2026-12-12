// Claves de traducción compartidas por las pantallas de pedidos.
import type { DeliveryType, OrderPriority, OrderStatus } from '../../api/orders.api'

export const TYPE_KEYS: Record<DeliveryType, string> = {
  Parcel: 'orders.types.Parcel',
  Documents: 'orders.types.Documents',
  Perishable: 'orders.types.Perishable',
}

export const PRIORITY_KEYS: Record<OrderPriority, string> = {
  Low: 'orders.priorities.Low',
  Medium: 'orders.priorities.Medium',
  Urgent: 'orders.priorities.Urgent',
}

export const STATUS_KEYS: Record<OrderStatus, string> = {
  Pending: 'orders.statuses.Pending',
  InRoute: 'orders.statuses.InRoute',
  Delivered: 'orders.statuses.Delivered',
  Returned: 'orders.statuses.Returned',
}
