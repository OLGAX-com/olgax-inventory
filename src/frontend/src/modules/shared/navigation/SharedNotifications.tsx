import { useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ChatUnreadContext } from '../chat/chatSessionContext'
import { PortalIcon, type PortalIconName } from './PortalIcon'
import './navigation.css'

export type PortalNotification = {
  id: string
  title: string
  detail: string
  time?: string
  icon?: PortalIconName
  /** Active operational alerts are distinct from unread messages. */
  read?: boolean
  active?: boolean
  /** An incoming feed item without a supported read/dismiss operation. */
  readOnly?: boolean
  onOpen?: () => void
  onDismiss?: () => void
}

export type SharedNotificationsProps = {
  items: readonly PortalNotification[]
  subtitle?: string
  emptyMessage?: string
  notice?: string
  onMarkAllRead?: () => void
  markAllLabel?: string
  onClearAll?: () => void
  onChat?: () => void
  onOpen?: () => void
  openTriggerRef?: { current: (() => void) | null }
  busy?: boolean
  extra?: ReactNode
  buttonClassName?: string
}

/** A shared bell; the role adapter remains responsible for reads, dismissals and permissions. */
export function SharedNotifications({
  items,
  subtitle = 'Updates from your workspace',
  emptyMessage = 'No notifications remaining.',
  notice,
  onMarkAllRead,
  markAllLabel = 'Mark all as read',
  onClearAll,
  onChat,
  onOpen,
  openTriggerRef,
  busy = false,
  extra,
  buttonClassName = '',
}: SharedNotificationsProps) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const onOpenRef = useRef(onOpen)
  const id = useId()
  const chatCount = useContext(ChatUnreadContext)
  const unreadChat = onChat ? chatCount : 0
  const unreadItems = items.filter((item) => !item.active && !item.readOnly && !item.read).length
  const activeCount = items.filter((item) => item.active).length
  const updateCount = items.filter((item) => item.readOnly && !item.active && !item.read).length
  const count = unreadItems + activeCount + updateCount + unreadChat
  const close = (focus = false) => {
    setOpen(false)
    if (focus) trigger.current?.focus()
  }
  useEffect(() => {
    onOpenRef.current = onOpen
  })
  useEffect(() => {
    if (!openTriggerRef) return
    openTriggerRef.current = () => {
      onOpenRef.current?.()
      setOpen(true)
      window.requestAnimationFrame(() => closeBtnRef.current?.focus())
    }
    return () => {
      openTriggerRef.current = null
    }
  }, [openTriggerRef])
  useEffect(() => {
    if (!open) return
    const outside = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', keyboard)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', keyboard)
    }
  }, [open])
  return (
    <div ref={root} className="portal-notification-anchor">
      <button
        ref={trigger}
        type="button"
        className={`portal-bell ${buttonClassName}`}
        aria-label={`Notifications (${count} updates)`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => {
          if (!open) onOpen?.()
          setOpen((value) => !value)
        }}
      >
        <PortalIcon name="bell" size={22} />
        {count > 0 && (
          <span className="portal-bell-count" aria-hidden="true">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>
      {open && (
        <section
          id={id}
          className="portal-notification-panel"
          role="dialog"
          aria-label="Notifications"
        >
          <div className="portal-notification-heading">
            <div>
              <h2>
                Notifications{' '}
                {count > 0 && <span className="portal-notification-total">{count}</span>}
              </h2>
              <p>{subtitle}</p>
            </div>
            <button
              ref={closeBtnRef}
              type="button"
              className="portal-notification-close"
              aria-label="Close notifications"
              onClick={() => close(true)}
            >
              <PortalIcon name="close" size={19} />
            </button>
          </div>
          <div className="portal-notification-list">
            {notice && (
              <p className="portal-notification-note" role="status">
                {notice}
              </p>
            )}
            {unreadChat > 0 && (
              <article className="portal-notification-item" data-unread="true">
                <span className="portal-notification-symbol">
                  <PortalIcon name="chat" />
                </span>
                <div>
                  <strong>Unread chat messages</strong>
                  <p>
                    {unreadChat} unread {unreadChat === 1 ? 'message' : 'messages'} in your private
                    conversations.
                  </p>
                  <button
                    type="button"
                    className="portal-notification-link"
                    onClick={() => {
                      close()
                      onChat?.()
                    }}
                  >
                    Open Chat
                  </button>
                </div>
              </article>
            )}
            {items.map((item) => (
              <article
                key={item.id}
                className="portal-notification-item"
                data-unread={!item.read && !item.active && !item.readOnly}
                data-active={!!item.active}
              >
                <span className="portal-notification-symbol">
                  <PortalIcon name={item.icon ?? 'bell'} />
                </span>
                <div>
                  <strong>{item.title}</strong>
                  <p>{item.detail}</p>
                  {item.time && <small>{item.time}</small>}
                  {item.active && <small>Active alert</small>}
                  {item.readOnly && <small>Read-only update</small>}
                  {item.onOpen && (
                    <button
                      type="button"
                      className="portal-notification-link"
                      onClick={() => {
                        close()
                        item.onOpen?.()
                      }}
                    >
                      View details
                    </button>
                  )}
                </div>
                {item.onDismiss && (
                  <button
                    type="button"
                    className="portal-notification-dismiss"
                    disabled={busy}
                    aria-label={`Dismiss ${item.title}`}
                    onClick={item.onDismiss}
                  >
                    <PortalIcon name="close" size={17} />
                  </button>
                )}
              </article>
            ))}
            {items.length === 0 && unreadChat === 0 && (
              <div className="portal-notification-empty">
                <PortalIcon name="bell" size={26} />
                <strong>{notice ? 'No updates to display' : 'All caught up'}</strong>
                <p>{emptyMessage}</p>
              </div>
            )}
            {extra}
          </div>
          <footer className="portal-notification-footer">
            <span>
              {unreadItems + unreadChat} unread{activeCount > 0 ? ` · ${activeCount} active` : ''}
              {updateCount > 0 ? ` · ${updateCount} updates` : ''}
            </span>
            <div>
              {onClearAll && items.length > 0 && (
                <button type="button" disabled={busy} onClick={onClearAll}>
                  Clear all
                </button>
              )}
              {onMarkAllRead && (
                <button type="button" disabled={busy || unreadItems === 0} onClick={onMarkAllRead}>
                  {markAllLabel}
                </button>
              )}
            </div>
          </footer>
        </section>
      )}
    </div>
  )
}
