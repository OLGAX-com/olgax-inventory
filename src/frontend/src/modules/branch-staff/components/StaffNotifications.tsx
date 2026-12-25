import { useEffect, useState } from 'react'
import { SharedNotifications } from '../../shared/navigation/SharedNotifications'
import { staffStorageKey } from '../data/staffStorage'
import { useStaff } from '../data/staffStore'

type StaffNotificationData = {
  title: string
  description: string
  time: string
  urgent: boolean
}

// The store keeps only the titles. The other texts of the sample notifications are here.
const staffNotificationDetails: Record<string, Omit<StaffNotificationData, 'title'>> = {
  'Stock scan completed': {
    description: 'Fresh Milk (SKU-M01) count updated to 24 units at Moratuwa Branch.',
    time: 'Today · 9:42 AM',
    urgent: false,
  },
  'Low-stock request sent': {
    description: 'REQ-024: 60 Fresh Milk units requested. Awaiting Branch Manager review.',
    time: 'Today · 9:40 AM',
    urgent: false,
  },
  'Manager: Remove expired stock': {
    description: 'Fresh Cream (C-1910): isolate 8 expired units and stop sales.',
    time: 'Today · 9:15 AM',
    urgent: true,
  },
  'Manager: Apply approved offer': {
    description: 'Fresh Milk (M-2710): prioritize sale of 24 near-expiry units.',
    time: 'Today · 8:40 AM',
    urgent: true,
  },
  'Manager: Inspect damaged stock': {
    description: 'Cleaning Liquid (CL-2410): check and isolate 2 damaged units.',
    time: 'Yesterday',
    urgent: true,
  },
}

const detailFor = (title: string): StaffNotificationData => ({
  title,
  ...(staffNotificationDetails[title] ?? {
    description: 'An update from Moratuwa Branch.',
    time: 'Recently',
    urgent: false,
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
  const storageKey = staffStorageKey(username, 'notifications-read')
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
        const notification = detailFor(item)
        return {
          id: `${item}-${index}`,
          title: notification.title,
          detail: notification.description,
          time: notification.time,
          icon: notification.urgent ? 'exceptions' : 'requests',
          read: readTitles.includes(item),
          onDismiss: () => setNotifications(notifications.filter((_, i) => i !== index)),
        }
      })}
      onClearAll={() => setNotifications([])}
      onMarkAllRead={() => setReadTitles((prev) => [...new Set([...prev, ...notifications])])}
    />
  )
}
