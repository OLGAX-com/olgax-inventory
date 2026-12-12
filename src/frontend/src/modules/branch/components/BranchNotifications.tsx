import { useEffect, useRef, useState } from 'react'
import { BranchIcon } from './BranchIcon'
import '../styles/branch-notifications.css'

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
  { id: 1, category: 'stock', title: 'Low stock warning', message: 'Milk (SKU-001) is down to 2 units.\nReplenishment recommended.', time: '5 min ago', read: false },
  { id: 2, category: 'request', title: 'Stock request awaiting approval', message: 'Request REQ-0218 needs warehouse\nreview for 54 units.', time: '18 min ago', read: false },
  { id: 3, category: 'expiry', title: 'Expiry alert', message: '14 units across 2 batches have\nreached their expiry date.', time: '1 hour ago', read: false },
]

function storageKey(username: string) {
  return `aurevix-demo-branch-notifications-v1:${username}`
}

function loadNotifications(username: string): NotificationItem[] {
  try {
    const saved = window.sessionStorage.getItem(storageKey(username))
    if (!saved) return DEMO_NOTIFICATIONS.map(item => ({ ...item }))
    const parsed: unknown = JSON.parse(saved)
    if (!Array.isArray(parsed)) return DEMO_NOTIFICATIONS.map(item => ({ ...item }))
    const allowed = new Set(DEMO_NOTIFICATIONS.map(item => item.id))
    return parsed.filter((item): item is NotificationItem =>
      item !== null && typeof item === 'object' &&
      typeof item.id === 'number' && allowed.has(item.id) &&
      typeof item.read === 'boolean' &&
      typeof item.title === 'string' && typeof item.message === 'string'
    )
  } catch {
    return DEMO_NOTIFICATIONS.map(item => ({ ...item }))
  }
}

/** A small accessible line icon fallback while the exact Figma SVG asset is unavailable. */
function FallbackIcon({ name }: { name: 'stock' | 'request' | 'expiry' | 'trash' | 'check' }) {
  if (name === 'stock' || name === 'expiry') return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" width="20" height="20"><path d="M12 5v9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/><circle cx="12" cy="18" r="1.4" fill="currentColor"/></svg>
  if (name === 'request') return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" width="20" height="20" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6 18 18 6M9 6h9v9"/></svg>
  if (name === 'trash') return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" width="17" height="17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/></svg>
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" width="25" height="25" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>
}

const assetPaths = {
  stock: 'stock',
  request: 'request',
  expiry: 'expiry',
  trash: 'trash',
  check: 'all-clear',
} as const

/** Original exported Figma SVG is placed over the local fallback when downloaded. */
function NotificationIcon({ name, theme }: { name: keyof typeof assetPaths; theme: 'light' | 'dark' }) {
  return <span className="bm-np-icon-asset" aria-hidden="true">
    <FallbackIcon name={name}/>
    <img alt="" src={`/branch-notifications/${assetPaths[name]}-${theme}.svg`} onError={event => { event.currentTarget.style.display = 'none' }}/>
  </span>
}

export function BranchNotifications({ username, theme, onOpen, closeWhen = false }: { username: string; theme: 'light' | 'dark'; onOpen?: () => void; closeWhen?: boolean }) {
  const [items, setItems] = useState<NotificationItem[]>(() => loadNotifications(username))
  const [isOpen, setIsOpen] = useState(false)
  const anchorRef = useRef<HTMLDivElement>(null)
  const unread = items.filter(item => !item.read).length

  useEffect(() => {
    if (closeWhen) queueMicrotask(() => setIsOpen(false))
  }, [closeWhen])

  useEffect(() => {
    try { window.sessionStorage.setItem(storageKey(username), JSON.stringify(items)) } catch { /* Storage may be disabled */ }
  }, [items, username])

  useEffect(() => {
    if (!isOpen) return
    const onPointer = (event: PointerEvent) => {
      if (!anchorRef.current?.contains(event.target as Node)) setIsOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [isOpen])

  return <div className="bm-action-anchor bm-np-anchor" ref={anchorRef}>
    <button type="button" className="bm-icon-button bm-bell" onClick={() => { if (!isOpen) onOpen?.(); setIsOpen(value => !value) }} aria-label={`Notifications (${unread} unread)`} aria-expanded={isOpen} aria-haspopup="dialog" aria-controls="bm-branch-notifications">
      <BranchIcon name="bell" size={22}/>
      {unread > 0 && <span className="bm-notification-count">{unread}</span>}
    </button>
    {isOpen && <section className="bm-np-panel" id="bm-branch-notifications" role="dialog" aria-label="Branch notifications">
      <div className="bm-np-heading">
        <div className="bm-np-title-line"><h2>Notifications</h2><span className="bm-np-count">{unread} new</span></div>
        <p>Latest updates from your branch</p>
        <button type="button" className="bm-np-close" aria-label="Close notifications" onClick={() => setIsOpen(false)}>×</button>
      </div>
      <div className="bm-np-divider"/>
      {items.length > 0 ? <>
        <div className="bm-np-list">
          {items.map(item => <article className={`bm-np-card bm-np-card--${item.category}${item.read ? ' bm-np-card--read' : ''}`} key={item.id}>
            <span className="bm-np-card-icon"><NotificationIcon name={item.category} theme={theme}/></span>
            <div className="bm-np-card-text"><h3>{item.title}</h3><p>{item.message}</p><time>{item.time}</time></div>
            <button type="button" className="bm-np-trash" title={`Delete ${item.title}`} aria-label={`Delete ${item.title}`} onClick={() => setItems(current => current.filter(entry => entry.id !== item.id))}><NotificationIcon name="trash" theme={theme}/></button>
          </article>)}
        </div>
        <footer className="bm-np-footer">
          <span>{unread > 0 ? `You have ${unread} unread notification${unread === 1 ? '' : 's'}` : 'No unread notifications'}</span>
          <div className="bm-np-footer-actions">
            <button type="button" className="bm-np-clear" onClick={() => setItems([])}>Clear all</button>
            <button type="button" className="bm-np-read" disabled={unread === 0} onClick={() => setItems(current => current.map(item => ({ ...item, read: true })))}>Mark all as read</button>
          </div>
        </footer>
      </> : <>
        <div className="bm-np-empty"><NotificationIcon name="check" theme={theme}/><strong>All caught up!</strong><span>No notifications remaining</span></div>
        <footer className="bm-np-footer bm-np-footer--empty"><span>No unread notifications</span></footer>
      </>}
    </section>}
  </div>
}
