import type { ReactNode } from 'react'
import {
  SharedNotifications,
  type PortalNotification,
} from '../../shared/navigation/SharedNotifications'
import type { Entry, Stock, Workspace } from './branchApi'

export function ManagerNotifications({
  data,
  issues,
  low,
  read,
  busy,
  deliveryPreview,
  onChat,
}: {
  data?: Workspace
  issues: Entry[]
  low: Stock[]
  read: () => void
  busy: boolean
  deliveryPreview?: ReactNode
  onChat: () => void
}) {
  const rows: PortalNotification[] = [
    ...issues.map(
      (e): PortalNotification => ({
        id: 'activity-' + e.id,
        icon: ['Damage', 'Expiry', 'Near expiry'].includes(e.kind) ? 'exceptions' : 'requests',
        title: e.kind,
        detail: e.note,
        time: new Date(e.reviewedUtc ?? e.createdUtc).toLocaleString(),
      }),
    ),
    ...low.map(
      (s): PortalNotification => ({
        id: 'stock-' + s.skuId,
        icon: 'inventory',
        active: true,
        title: s.quantity ? 'Low stock' : 'Out of stock',
        detail:
          (data?.catalog.find((item) => item.id === s.skuId)?.name ?? 'Item') +
          ' · ' +
          s.quantity +
          ' units on hand',
      }),
    ),
  ]
  return (
    <SharedNotifications
      items={rows}
      subtitle={data?.member.name ?? 'Branch workspace'}
      notice={!data ? 'Branch records are not available yet.' : undefined}
      onMarkAllRead={issues.length > 0 ? read : undefined}
      markAllLabel="Mark activity read"
      busy={busy}
      onChat={onChat}
      extra={deliveryPreview}
    />
  )
}
