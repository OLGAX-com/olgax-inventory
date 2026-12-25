import type { PortalNotification } from '../../shared/navigation/SharedNotifications'
import type { Workspace as SupplierWorkspace } from '../../supplier/types/portal'
import type { PurchasingData, PurchasingRoute } from '../types/domain.ts'

/** A notification and the screen that it opens. */
export type PurchasingNotification = PortalNotification & { route: PurchasingRoute }

export function demoNotifications(data: PurchasingData): PurchasingNotification[] {
  return data.notifications.map((item) => ({
    id: item.id,
    title: item.title,
    detail:
      item.body +
      (item.documentReference ? ` · Sample document reference: ${item.documentReference}` : ''),
    time: item.at,
    icon: 'requests',
    readOnly: true,
    route: { screen: 'P05', orderId: item.orderId },
  }))
}

/** Read-only because the buyer endpoint has no command that marks an event as read. */
export function supplierNotifications(
  workspace: SupplierWorkspace | undefined,
): PurchasingNotification[] {
  if (!workspace) return []
  const routeOf = (reference: string): PurchasingRoute => {
    const order = workspace.orders.find((item) => item.reference === reference)
    return order ? { screen: 'P11', deliveryId: order.id } : { screen: 'P07' }
  }
  return workspace.events
    .filter((event) => event.incoming && !event.dismissed)
    .map((event) => ({
      id: event.id,
      title: [event.kind, event.reference].join(' ').trim(),
      detail: [event.status, event.text].filter(Boolean).join(' · '),
      time: new Date(event.at).toLocaleString(),
      read: event.read,
      readOnly: true,
      icon: event.kind === 'Chat' ? 'chat' : 'requests',
      route: routeOf(event.reference),
    }))
}
