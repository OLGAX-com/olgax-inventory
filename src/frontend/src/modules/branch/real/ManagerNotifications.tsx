import type { ReactNode } from 'react'
import {
  SharedNotifications,
  type PortalNotification,
} from '../../shared/navigation/SharedNotifications'
import { isException, isLowStock } from '../services/branchRules'
import { productById, latestRequestEvents } from '../services/branchViews'
import type { Workspace } from './branchApi'
import { unreadActivity } from './managerRecords'

/** The notification bell of managers and staff: new branch activity first, then low stock. */
export function ManagerNotifications({
  data,
  userId,
  manager,
  onMarkRead,
  busy,
  deliveryPreview,
  onChat,
}: {
  data?: Workspace
  userId: string
  manager: boolean
  onMarkRead: () => void
  busy: boolean
  deliveryPreview?: ReactNode
  onChat: () => void
}) {
  const activity = data ? unreadActivity(data, userId, manager) : []
  const lowStock = data ? data.stocks.filter(isLowStock) : []
  const events = data && latestRequestEvents(data)
  const items: PortalNotification[] = [
    ...activity.map((entry): PortalNotification => ({
      id: 'activity-' + entry.id,
      icon: isException(entry) ? 'exceptions' : 'requests',
      title: events?.has(entry.id) ? entry.kind + ' · ' + events.get(entry.id)?.stage : entry.kind,
      detail: events?.get(entry.id)?.comment || entry.note,
      time: new Date(entry.reviewedUtc ?? entry.createdUtc).toLocaleString(),
    })),
    ...lowStock.map((stock): PortalNotification => {
      const product = data && productById(data, stock.skuId)
      return {
        id: 'stock-' + stock.skuId,
        icon: 'inventory',
        active: true,
        title: stock.quantity ? 'Low stock' : 'Out of stock',
        detail: `${product?.name ?? 'Item'} · ${stock.quantity} units on hand`,
      }
    }),
  ]
  return (
    <SharedNotifications
      items={items}
      subtitle={data?.member.name ?? 'Branch workspace'}
      notice={!data ? 'Branch records are not available yet.' : undefined}
      onMarkAllRead={activity.length > 0 ? onMarkRead : undefined}
      markAllLabel="Mark activity read"
      busy={busy}
      onChat={onChat}
      extra={deliveryPreview}
    />
  )
}
