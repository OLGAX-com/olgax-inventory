// STAFF_NOTIFICATION_LOGIN_RESET_V3: read/unread state is scoped to current sign-in.
import { useEffect, useMemo, useRef, useState } from 'react'
import { BranchIcon } from '../../branch/components/BranchIcon'
import { useStaff } from '../data/staffStore'
import '../styles/staff-notifications.css'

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
    time: 'Today · 9:42 AM', symbol: '✓', tone: 'teal',
  },
  'Low-stock request sent': {
    description: 'REQ-024: 60 Fresh Milk units requested. Awaiting Branch Manager review.',
    time: 'Today · 9:40 AM', symbol: '↗', tone: 'blue',
  },
  'Manager: Remove expired stock': {
    description: 'Fresh Cream (C-1910): isolate 8 expired units and stop sales.',
    time: 'Today · 9:15 AM', symbol: '!', tone: 'red',
  },
  'Manager: Apply approved offer': {
    description: 'Fresh Milk (M-2710): prioritize sale of 24 near-expiry units.',
    time: 'Today · 8:40 AM', symbol: '%', tone: 'amber',
  },
  'Manager: Inspect damaged stock': {
    description: 'Cleaning Liquid (CL-2410): check and isolate 2 damaged units.',
    time: 'Yesterday', symbol: '!', tone: 'red',
  },
}

const detailFor = (title: string): StaffNotificationData => ({
  title,
  ...(staffNotificationDetails[title] ?? {
    description: 'An update from Moratuwa Branch.', time: 'Recently', symbol: '•', tone: 'blue' as const,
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

type Props = {
  username: string
  theme: 'light' | 'dark'
  closeWhen?: boolean
  onOpen?: () => void
}

export function StaffNotifications({ username, theme, closeWhen, onOpen }: Props) {
  const { notifications, setNotifications } = useStaff()
  const [open, setOpen] = useState(false)
  const storageKey = `aurevix-branch-staff-v1-${username}-notifications-read`
  const [readTitles, setReadTitles] = useState<string[]>(() => loadRead(storageKey))
  const rootRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)

  // Save read-state in the same browser-local storage family as the StaffProvider.
  useEffect(() => {
    try { window.sessionStorage.setItem(storageKey, JSON.stringify(readTitles)) } catch { /* optional */ }
  }, [readTitles, storageKey])

  useEffect(() => {
    if (closeWhen) queueMicrotask(() => setOpen(false))
  }, [closeWhen])

  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    titleRef.current?.focus()
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const unread = useMemo(() => notifications.filter(n => !readTitles.includes(n)).length, [notifications, readTitles])
  const removeAt = (index: number) => {
    setNotifications(notifications.filter((_, i) => i !== index))
  }
  const clearAll = () => setNotifications([])
  const markAllRead = () => setReadTitles(prev => [...new Set([...prev, ...notifications])])

  return <div className="bs-anchor bs-staff-np-anchor" ref={rootRef}>
    <button
      type="button"
      className="bs-icon-button"
      aria-label={`Notifications (${unread} unread)`}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={() => {
        if (!open) onOpen?.()
        setOpen(v => !v)
      }}
    >
      <BranchIcon name="bell" size={22} />
      {unread > 0 && <span className="bs-count">{unread > 99 ? '99+' : unread}</span>}
    </button>
    {open && <section className={`bs-staff-np bs-staff-np--${theme}`} role="dialog" aria-label="Branch Staff notifications" aria-modal="false">
      <div className="bs-staff-np-head">
        <div className="bs-staff-np-titleline">
          <h2 ref={titleRef} tabIndex={-1}>Notifications</h2>
          <span className="bs-staff-np-count">{unread} new</span>
        </div>
        <p>{notifications.length ? 'Updates for Nimal · Moratuwa Branch' : 'Latest updates from your branch'}</p>
        <button className="bs-staff-np-close" type="button" onClick={() => setOpen(false)} aria-label="Close notifications">×</button>
      </div>

      {notifications.length > 0 ? <>
        <div className="bs-staff-np-list">
          {notifications.map((item, index) => {
            const n = detailFor(item)
            const isRead = readTitles.includes(item)
            return <article className={`bs-staff-np-item bs-staff-np-item--${n.tone} ${isRead ? 'bs-staff-np-item--read' : ''}`} key={`${item}-${index}`}>
              <span className="bs-staff-np-symbol" aria-hidden="true">{n.symbol}</span>
              <div className="bs-staff-np-item-body">
                <strong>{n.title}</strong>
                <p>{n.description}</p>
                <time>{n.time}</time>
              </div>
              <button className="bs-staff-np-delete" type="button" aria-label={`Delete notification: ${n.title}`} title="Delete notification" onClick={() => removeAt(index)}>
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m5 4v7m4-7v7"/></svg>
              </button>
            </article>
          })}
        </div>
        <div className="bs-staff-np-footer">
          <span>{unread ? `You have ${unread} unread notification${unread === 1 ? '' : 's'}` : 'No unread notifications'}</span>
          <div className="bs-staff-np-actions">
            <button type="button" className="bs-staff-np-clear" onClick={clearAll}>Clear all</button>
            <button type="button" className="bs-staff-np-read" onClick={markAllRead} disabled={unread === 0}>Mark all as read</button>
          </div>
        </div>
      </> : <>
        <div className="bs-staff-np-empty">
          <span className="bs-staff-np-empty-icon" aria-hidden="true">
            <img src={`/figma/branch-staff/notifications/all-clear-${theme}.svg`} alt="" onError={e => {e.currentTarget.style.display = 'none'}} />
            <svg className="bs-staff-np-empty-fallback" width="25" height="25" viewBox="0 0 25 25" fill="none" aria-hidden="true"><circle cx="12.5" cy="12.5" r="9.5" stroke="currentColor" strokeWidth="2"/><path d="m8.4 12.6 3.1 3.1 5.4-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </span>
          <strong>All caught up!</strong>
          <small>No notifications remaining</small>
        </div>
        <div className="bs-staff-np-footer bs-staff-np-footer--empty"><span>No unread notifications</span></div>
      </>}
    </section>}
  </div>
}
