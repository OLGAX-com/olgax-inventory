// STAFF_NOTIFICATION_LOGIN_RESET_V3: read/unread state is scoped to current sign-in.
import { useEffect, useState } from 'react'
import { SharedNotifications } from '../../shared/navigation/SharedNotifications'
import { useStaff } from '../data/staffStore'

type NotificationTone = 'teal' | 'blue' | 'red' | 'amber'
type StaffNotificationData = {
  title: string
  description: string
  time: string
  symbol: string
  tone: NotificationTone
}

// These are the five Branch Staff notifications shown by the Figma design.
// A string-keyed lookup preserves compatibility with the existing StaffProvider store.
const staffNotificationDetails: Record<string, Omit<StaffNotificationData, 'title'>> = {
  'Stock scan completed': {
    description: 'Fresh Milk (SKU-M01) count updated to 24 units at Moratuwa Branch.',
    time: 'Today · 9:42 AM',
    symbol: '✓',
    tone: 'teal',
  },
  'Low-stock request sent': {
    description: 'REQ-024: 60 Fresh Milk units requested. Awaiting Branch Manager review.',
    time: 'Today · 9:40 AM',
    symbol: '↗',
    tone: 'blue',
  },
  'Manager: Remove expired stock': {
    description: 'Fresh Cream (C-1910): isolate 8 expired units and stop sales.',
    time: 'Today · 9:15 AM',
    symbol: '!',
    tone: 'red',
  },
  'Manager: Apply approved offer': {
    description: 'Fresh Milk (M-2710): prioritize sale of 24 near-expiry units.',
    time: 'Today · 8:40 AM',
    symbol: '%',
    tone: 'amber',
  },
  'Manager: Inspect damaged stock': {
    description: 'Cleaning Liquid (CL-2410): check and isolate 2 damaged units.',
    time: 'Yesterday',
    symbol: '!',
    tone: 'red',
  },
}

const detailFor = (title: string): StaffNotificationData => ({
  title,
  ...(staffNotificationDetails[title] ?? {
    description: 'An update from Moratuwa Branch.',
    time: 'Recently',
    symbol: '•',
    tone: 'blue' as const,
  }),
})

const loadRead = (key: string): string[] => {
  try {
    const value: unknown = JSON.parse(window.sessionStorage.getItem(key) || '[]')
    return Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function StaffNotifications({
  username,
  onChat,
  onOpen,
}: {
  username: string
  onChat: () => void
  onOpen?: () => void
}) {
  const { notifications, setNotifications } = useStaff()
  const storageKey = `aurevix-branch-staff-v1-${username}-notifications-read`
  const [readTitles, setReadTitles] = useState<string[]>(() => loadRead(storageKey))
  useEffect(() => {
    try {
      window.sessionStorage.setItem(storageKey, JSON.stringify(readTitles))
    } catch {
      /* optional */
    }
  }, [readTitles, storageKey])
  return (
    <SharedNotifications
      subtitle="Demo · Latest updates from your branch"
      onChat={onChat}
      onOpen={onOpen}
      items={notifications.map((item, index) => {
        const n = detailFor(item)
        return {
          id: `${item}-${index}`,
          title: n.title,
          detail: n.description,
          time: n.time,
          icon: n.tone === 'red' || n.tone === 'amber' ? 'exceptions' : 'requests',
          read: readTitles.includes(item),
          onDismiss: () => setNotifications(notifications.filter((_, i) => i !== index)),
        }
      })}
      onClearAll={() => setNotifications([])}
      onMarkAllRead={() => setReadTitles((prev) => [...new Set([...prev, ...notifications])])}
    />
  )
}
