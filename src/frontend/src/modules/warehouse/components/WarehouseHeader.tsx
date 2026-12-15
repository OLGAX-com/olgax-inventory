import { useState, useRef, useEffect } from 'react'
import { WarehouseIcon } from './WarehouseIcons'
import { warehouseNavigation } from './warehouseNav'
import { useWarehouse, type WarehousePage } from '../data/warehouseStore'

export function WarehouseHeader({
  username,
  theme,
  onThemeChange,
  onLogout,
  onNavigate,
  onMenuClick,
}: {
  username: string
  theme: 'light' | 'dark'
  onThemeChange: (t: 'light' | 'dark') => void
  onLogout: () => void
  onNavigate: (p: WarehousePage) => void
  onMenuClick: () => void
}) {
  const {
    profile, isRealMode, updatePreferences,
    products,
    notifications,
    unreadNotificationsCount,
    markAllNotificationsRead,
    dismissNotification,
  } = useWarehouse()

  const [notifOpen, setNotifOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const notifRef = useRef<HTMLDivElement>(null)
  const profileRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false)
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const trimmedSearch = searchQuery.trim().toLowerCase()
  const pageMatches = trimmedSearch
    ? warehouseNavigation.filter((n) => n.label.toLowerCase().includes(trimmedSearch)).slice(0, 4)
    : []
  const skuMatches = trimmedSearch
    ? products
        .filter(
          (p) =>
            p.name.toLowerCase().includes(trimmedSearch) ||
            p.sku.toLowerCase().includes(trimmedSearch)
        )
        .slice(0, 3)
    : []

  return (
    <header className="wm-header">
      <button
        type="button"
        className="wm-menu-btn"
        onClick={onMenuClick}
        aria-label="Toggle menu"
      >
        <WarehouseIcon name="menu" size={20} />
      </button>

      <div className="wm-workspace-identity">
        <strong>AUREVIX Central Warehouse</strong>
        <span>Multi-branch inventory management</span>
      </div>

      <div className="wm-header-search-wrap">
        <div className="wm-header-search">
          <WarehouseIcon name="search" size={17} className="wm-header-search-icon" />
          <input
            ref={searchRef}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search items, transactions, or anything…"
            className="wm-search-input"
            aria-label="Global warehouse search"
          />
          <kbd className="wm-shortcut-kbd">Ctrl+S</kbd>
        </div>

        {(pageMatches.length > 0 || skuMatches.length > 0) && (
          <div className="wm-search-dropdown" role="listbox">
            {pageMatches.map((item) => (
              <button
                key={item.id}
                type="button"
                className="wm-search-result-btn"
                onClick={() => {
                  onNavigate(item.id)
                  setSearchQuery('')
                }}
              >
                <span>{item.label}</span>
                <small className="wm-td-muted">Page</small>
              </button>
            ))}
            {skuMatches.map((sku) => (
              <button
                key={sku.sku}
                type="button"
                className="wm-search-result-btn"
                onClick={() => {
                  onNavigate('inventory')
                  setSearchQuery('')
                }}
              >
                <span>
                  {sku.name} ({sku.sku})
                </span>
                <small className="wm-td-muted">{sku.stock} units</small>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="wm-header-right">
        {/* Notifications Flyout */}
        <div className="wm-dropdown-anchor" ref={notifRef}>
          <button
            type="button"
            className="wm-icon-btn"
            onClick={() => {
              setNotifOpen((v) => !v)
              setProfileOpen(false)
            }}
            aria-label="View notifications"
          >
            <WarehouseIcon name="bell" size={21} />
            {unreadNotificationsCount > 0 && <span className="wm-badge-unread">{unreadNotificationsCount}</span>}
          </button>

          {notifOpen && (
            <div
              className="wm-notif-flyout"
              role="dialog"
              aria-label="Location Movement & Alerts"
            >
              <div className="wm-notif-header">
                <div>
                  <strong>Location Movement & Alerts</strong>
                  <small>{unreadNotificationsCount} unread items</small>
                </div>
                {unreadNotificationsCount > 0 && (
                  <button
                    type="button"
                    className="wm-link-btn"
                    onClick={markAllNotificationsRead}
                  >
                    Mark all read
                  </button>
                )}
              </div>

              <div className="wm-notif-list">
                {notifications.length === 0 ? (
                  <div className="wm-notif-empty">No notifications right now</div>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`wm-notif-item ${!n.read ? 'wm-notif-item--unread' : ''}`}
                      onClick={() => {
                        if (n.page) {
                          onNavigate(n.page)
                          setNotifOpen(false)
                        }
                      }}
                    >
                      <div className={`wm-notif-dot wm-notif-dot--${n.tone}`} />
                      <div className="wm-notif-content">
                        <strong>{n.title}</strong>
                        <p>{n.detail}</p>
                        <span>{n.time}</span>
                      </div>
                      <button
                        type="button"
                        className="wm-notif-dismiss"
                        onClick={(e) => {
                          e.stopPropagation()
                          dismissNotification(n.id)
                        }}
                        aria-label="Dismiss notification"
                      >
                        ×
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Theme Switcher Toggle */}
        <button
          type="button"
          className="wm-icon-btn"
          onClick={() => {
            const next = theme === 'dark' ? 'light' : 'dark'
            if (isRealMode) void updatePreferences({ themePreference: next }).catch(() => { /* Provider shows the error. */ })
            else onThemeChange(next)
          }}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
        >
          <WarehouseIcon name={theme === 'dark' ? 'moon' : 'sun'} size={21} />
        </button>

        {/* User Profile Pill */}
        <div className="wm-dropdown-anchor" ref={profileRef}>
          <button
            type="button"
            className="wm-profile-chip"
            onClick={() => {
              setProfileOpen((v) => !v)
              setNotifOpen(false)
            }}
            aria-label="User profile menu"
          >
            <div className="wm-profile-avatar">
              {profile.photo ? (
                <img
                  src={profile.photo}
                  alt={profile.displayName || username}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '999px' }}
                />
              ) : (
                <WarehouseIcon name="user" size={22} />
              )}
            </div>
            <div className="wm-profile-text">
              <strong>{profile.displayName || username}</strong>
              <small>{profile.role}</small>
            </div>
            <WarehouseIcon name="chevron" size={14} className="wm-chevron-icon" />
          </button>

          {profileOpen && (
            <div className="wm-profile-menu" role="menu">
              <div className="wm-profile-menu-head">
                <strong>{profile.displayName}</strong>
                <small>{profile.email}</small>
                <span className="wm-context-pill" style={{ width: 'fit-content', marginTop: '4px' }}>
                  {profile.facilityCode}
                </span>
              </div>
              <div className="wm-menu-divider" />
              <button
                type="button"
                className="wm-menu-item"
                onClick={() => {
                  onNavigate('profile')
                  setProfileOpen(false)
                }}
              >
                <WarehouseIcon name="profile" size={16} />
                <span>My Profile</span>
              </button>
              <button
                type="button"
                className="wm-menu-item"
                onClick={() => {
                  onNavigate('settings')
                  setProfileOpen(false)
                }}
              >
                <WarehouseIcon name="settings" size={16} />
                <span>Settings</span>
              </button>
              <button
                type="button"
                className="wm-menu-item"
                onClick={() => {
                  onNavigate('chat')
                  setProfileOpen(false)
                }}
              >
                <WarehouseIcon name="chat" size={16} />
                <span>Private Chat</span>
              </button>
              <div className="wm-menu-divider" />
              <button
                type="button"
                className="wm-menu-item wm-menu-item--danger"
                onClick={onLogout}
              >
                <WarehouseIcon name="logout" size={16} />
                <span>Logout</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
