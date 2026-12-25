import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { ChatUnreadBadge } from '../chat/ChatUnreadBadge'
import { PortalIcon, type PortalIconName } from './PortalIcon'
import { SharedSupport } from './SharedSupport'
import './navigation.css'

export type PortalNavigationItem<Page extends string> = {
  id: Page
  label: string
  icon: PortalIconName
  customIcon?: ReactNode
  shortLabel?: string
  secondary?: boolean
  active?: boolean
  disabled?: boolean
  chat?: boolean
}

export type SharedSidebarProps<Page extends string> = {
  role: string
  items: readonly PortalNavigationItem<Page>[]
  activePage: Page
  onNavigate: (page: Page) => void
  onLogout: () => void
  mobileOpen: boolean
  onMobileClose: () => void
  className?: string
  brandSubtitle?: string
  navClassName?: string
  logoutClassName?: string
  itemClassName?: (active: boolean) => string
  children?: ReactNode
}

/** Navigation is supplied by the role; this component grants no permissions. */
export function SharedSidebar<Page extends string>({
  role,
  items,
  activePage,
  onNavigate,
  onLogout,
  mobileOpen,
  onMobileClose,
  brandSubtitle = 'INVENTORY MANAGEMENT',
  className = '',
  navClassName = '',
  logoutClassName = '',
  itemClassName,
  children,
}: SharedSidebarProps<Page>) {
  const chat = items.find((item) => (item.chat || item.id === 'chat') && !item.disabled)
  const closeRef = useRef<HTMLButtonElement>(null)
  const sidebarRef = useRef<HTMLElement>(null)
  const closeMenu = useRef(onMobileClose)
  useEffect(() => {
    closeMenu.current = onMobileClose
  }, [onMobileClose])
  useEffect(() => {
    if (!mobileOpen) return
    const media = window.matchMedia('(max-width: 900px)')
    if (!media.matches) {
      closeMenu.current()
      return
    }
    const onResize = () => {
      if (!media.matches) closeMenu.current()
    }
    media.addEventListener('change', onResize)
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const sidebar = sidebarRef.current
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (!media.matches || document.querySelector('dialog[open]')) return
      if (event.key === 'Escape') closeMenu.current()
      if (event.key === 'Tab') {
        const buttons =
          sidebarRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
        if (!buttons?.length) return
        const first = buttons[0],
          last = buttons[buttons.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      media.removeEventListener('change', onResize)
      document.body.style.overflow = originalOverflow
      if (
        previous?.isConnected &&
        previous.getClientRects().length &&
        (document.activeElement === document.body || sidebar?.contains(document.activeElement))
      )
        previous.focus()
    }
  }, [mobileOpen])

  return (
    <>
      {mobileOpen && (
        <button
          type="button"
          className="portal-sidebar-backdrop"
          aria-label="Close sidebar"
          onClick={onMobileClose}
        />
      )}
      <aside
        ref={sidebarRef}
        id="portal-navigation"
        className={`portal-sidebar ${className}`}
        data-open={mobileOpen}
        aria-label={`${role} workspace sidebar`}
      >
        <div className="portal-brand">
          <img src="/figma-assets/aurevix-logo.png" alt="AUREVIX logo" width="42" height="42" />
          <div>
            <strong>AUREVIX</strong>
            <small>{brandSubtitle}</small>
          </div>
          <button
            ref={closeRef}
            className="portal-close-nav"
            type="button"
            onClick={onMobileClose}
            aria-label="Close navigation"
          >
            <PortalIcon name="close" />
          </button>
        </div>
        <nav className={`portal-navigation ${navClassName}`} aria-label={`${role} navigation`}>
          {items.map((item) => {
            const active = item.active ?? item.id === activePage
            return (
              <button
                key={item.id}
                type="button"
                className={`portal-nav-item ${itemClassName?.(active) ?? ''}`}
                data-secondary={item.secondary || undefined}
                aria-label={item.shortLabel ? item.shortLabel + ' (' + item.label + ')' : undefined}
                aria-current={active ? 'page' : undefined}
                disabled={item.disabled}
                onClick={() => {
                  onNavigate(item.id)
                  onMobileClose()
                }}
              >
                {item.customIcon ?? <PortalIcon name={item.icon} />}
                <span className="portal-nav-label">{item.label}</span>
                {item.shortLabel && <span className="portal-nav-short">{item.shortLabel}</span>}
                {(item.chat || item.id === 'chat') && <ChatUnreadBadge />}
              </button>
            )
          })}
        </nav>
        <div className="portal-sidebar-footer">
          <SharedSupport
            role={role}
            onContact={
              chat
                ? () => {
                    onNavigate(chat.id)
                    onMobileClose()
                  }
                : undefined
            }
          />
          <button type="button" className={`portal-logout ${logoutClassName}`} onClick={onLogout}>
            <PortalIcon name="logout" />
            Logout
          </button>
        </div>
      </aside>
      {children}
    </>
  )
}
