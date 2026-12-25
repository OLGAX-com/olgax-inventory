import { useEffect, useState } from 'react'
import { SharedNotifications } from '../../shared/navigation/SharedNotifications'

type NotificationCategory = 'stock' | 'request' | 'expiry'
type NotificationItem = {
  id: number
  category: NotificationCategory
  title: string
  message: string
  time: string
  read: boolean
}

const DEMO_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 1,
    category: 'stock',
    title: 'Low stock warning',
    message: 'Milk (SKU-001) is down to 2 units.\nReplenishment recommended.',
    time: '5 min ago',
    read: false,
  },
  {
    id: 2,
    category: 'request',
    title: 'Stock request awaiting approval',
    message: 'Request REQ-0218 needs warehouse\nreview for 54 units.',
    time: '18 min ago',
    read: false,
  },
  {
    id: 3,
    category: 'expiry',
    title: 'Expiry alert',
    message: '14 units across 2 batches have\nreached their expiry date.',
    time: '1 hour ago',
    read: false,
  },
]

function storageKey(username: string) {
  return `aurevix-demo-branch-notifications-v1:${username}`
}

function loadNotifications(username: string): NotificationItem[] {
  try {
    const saved = window.sessionStorage.getItem(storageKey(username))
    if (!saved) return DEMO_NOTIFICATIONS.map((item) => ({ ...item }))
    const parsed: unknown = JSON.parse(saved)
    if (!Array.isArray(parsed)) return DEMO_NOTIFICATIONS.map((item) => ({ ...item }))
    const allowed = new Set(DEMO_NOTIFICATIONS.map((item) => item.id))
    return parsed.filter(
      (item): item is NotificationItem =>
        item !== null &&
        typeof item === 'object' &&
        typeof item.id === 'number' &&
        allowed.has(item.id) &&
        typeof item.read === 'boolean' &&
        typeof item.title === 'string' &&
        typeof item.message === 'string',
    )
  } catch {
    return DEMO_NOTIFICATIONS.map((item) => ({ ...item }))
  }
}

export function BranchNotifications({
  username,
  onChat,
  onOpen,
}: {
  username: string
  onChat: () => void
  onOpen?: () => void
}) {
  const [items, setItems] = useState<NotificationItem[]>(() => loadNotifications(username))
  useEffect(() => {
    try {
      window.sessionStorage.setItem(storageKey(username), JSON.stringify(items))
    } catch {
      /* Storage may be disabled */
    }
  }, [items, username])
  return (
    <SharedNotifications
      subtitle="Demo · Latest updates from your branch"
      onChat={onChat}
      onOpen={onOpen}
      items={items.map((item) => ({
        id: String(item.id),
        title: item.title,
        detail: item.message,
        time: item.time,
        read: item.read,
        icon: item.category === 'request' ? 'requests' : 'exceptions',
        onDismiss: () => setItems((current) => current.filter((entry) => entry.id !== item.id)),
      }))}
      onClearAll={() => setItems([])}
      onMarkAllRead={() => setItems((current) => current.map((item) => ({ ...item, read: true })))}
    />
  )
}
