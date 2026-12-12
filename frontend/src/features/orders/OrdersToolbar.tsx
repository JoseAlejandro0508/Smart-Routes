// Barra de búsqueda y filtros del banco de pedidos.
import { useTranslation } from 'react-i18next'
import { Filter, Search } from 'lucide-react'
import type { Zone } from '../../api/centers.api'
import type { DeliveryType, ListOrdersParams, OrderPriority, OrderStatus } from '../../api/orders.api'
import { PRIORITY_KEYS, STATUS_KEYS, TYPE_KEYS } from './orderLabels'

interface OrdersToolbarProps {
  search: string
  onSearchChange: (value: string) => void
  filters: ListOrdersParams
  onFilterChange: <K extends keyof ListOrdersParams>(key: K, value: ListOrdersParams[K]) => void
  zones: Zone[]
  zonesError: boolean
  onRetryZones: () => void
}

export function OrdersToolbar({
  search,
  onSearchChange,
  filters,
  onFilterChange,
  zones,
  zonesError,
  onRetryZones,
}: OrdersToolbarProps) {
  const { t } = useTranslation()

  return (
    <div className="flex flex-wrap gap-3 border-b border-neutral-200 p-4">
      <label className="relative min-w-[220px] flex-1">
        <span className="sr-only">{t('orders.search')}</span>
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
        <input
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={t('orders.searchPlaceholder')}
          className="h-10 w-full rounded-lg border border-neutral-200 pl-9 pr-3 text-sm outline-none focus:border-neutral-500"
        />
      </label>

      <label className="flex items-center gap-2 text-sm text-neutral-600">
        <Filter className="h-4 w-4" />
        <span className="sr-only">{t('orders.filterZone')}</span>
        <select
          value={filters.zoneId ?? ''}
          onChange={(event) => onFilterChange('zoneId', event.target.value ? Number(event.target.value) : undefined)}
          className="h-10 rounded-lg border border-neutral-200 bg-white px-3 outline-none focus:border-neutral-500"
        >
          <option value="">{t('orders.allZones')}</option>
          {zones.map((zone) => (
            <option key={zone.id} value={zone.id}>
              {zone.name}
            </option>
          ))}
        </select>
      </label>
      {zonesError && (
        <div className="flex items-center gap-2 text-sm text-rose-700" role="alert">
          <span>{t('orders.zonesError')}</span>
          <button type="button" onClick={onRetryZones} className="underline underline-offset-2">
            {t('orders.retry')}
          </button>
        </div>
      )}

      <select
        aria-label={t('orders.filterType')}
        value={filters.deliveryType ?? ''}
        onChange={(event) => onFilterChange('deliveryType', (event.target.value || undefined) as DeliveryType | undefined)}
        className="h-10 rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-neutral-500"
      >
        <option value="">{t('orders.allTypes')}</option>
        {Object.keys(TYPE_KEYS).map((value) => (
          <option key={value} value={value}>
            {t(TYPE_KEYS[value as DeliveryType])}
          </option>
        ))}
      </select>

      <select
        aria-label={t('orders.filterPriority')}
        value={filters.priority ?? ''}
        onChange={(event) => onFilterChange('priority', (event.target.value || undefined) as OrderPriority | undefined)}
        className="h-10 rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-neutral-500"
      >
        <option value="">{t('orders.allPriorities')}</option>
        {Object.keys(PRIORITY_KEYS).map((value) => (
          <option key={value} value={value}>
            {t(PRIORITY_KEYS[value as OrderPriority])}
          </option>
        ))}
      </select>

      <select
        aria-label={t('orders.filterStatus')}
        value={filters.status ?? ''}
        onChange={(event) => onFilterChange('status', (event.target.value || undefined) as OrderStatus | undefined)}
        className="h-10 rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-neutral-500"
      >
        <option value="">{t('orders.allStatuses')}</option>
        {Object.keys(STATUS_KEYS).map((value) => (
          <option key={value} value={value}>
            {t(STATUS_KEYS[value as OrderStatus])}
          </option>
        ))}
      </select>
    </div>
  )
}
