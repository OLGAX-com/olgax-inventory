import { useState, useRef, useEffect } from 'react'
import { WarehouseIcon } from './WarehouseIcons'
import { useWarehouse, type WarehousePage } from '../data/warehouseDemo'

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
  const { profile, notifications, unreadNotificationsCount, markAllNotificationsRead, dismissNotification } =
    useWarehouse()

  const [notifOpen, setNotifOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const notifRef = useRef<HTMLDivElement>(null)
  const profileRef = useRef<HTMLDivElement>(null)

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

  return (
    <header className="wm-header">
      <div className="wm-header-left">
        <button
          type="button"
          className="wm-menu-btn"
          onClick={onMenuClick}
          aria-label="Toggle menu"
        >
          <WarehouseIcon name="menu" size={20} />
        </button>

        <div className="wm-header-search">
          <WarehouseIcon name="search" size={17} className="wm-header-search-icon" />
          <input
            type="text"
            placeholder="Search warehouse SKUs, zones, branch requests or audits… (/)"
            className="wm-search-input"
          />
        </div>
      </div>

      <div className="wm-header-right">
        {/* Notifications Flyout */}
        <div className="wm-dropdown-anchor" ref={notifRef}>
          <button
            type="button"
            className="wm-icon-btn"
            onClick={() => setNotifOpen((v) => !v)}
            aria-label="View notifications"
          >
            <WarehouseIcon name="bell" size={20} />
            {unreadNotificationsCount > 0 && (
              <span className="wm-badge-unread">{unreadNotificationsCount}</span>
            )}
          </button>

          {notifOpen && (
            <div className="wm-notif-flyout wm-fade-in" role="dialog" aria-label="Location Movement & Alerts">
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
          onClick={() => onThemeChange(theme === 'dark' ? 'light' : 'dark')}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
        >
          <WarehouseIcon name={theme === 'dark' ? 'sun' : 'moon'} size={20} />
        </button>

        {/* User Profile Pill */}
        <div className="wm-dropdown-anchor" ref={profileRef}>
          <button
            type="button"
            className="wm-profile-chip"
            onClick={() => setProfileOpen((v) => !v)}
            aria-label="User profile menu"
          >
            <div className="wm-profile-avatar">
              <span>SS</span>
            </div>
            <div className="wm-profile-text">
              <strong>{profile.displayName || username}</strong>
              <small>{profile.role}</small>
            </div>
            <WarehouseIcon name="chevron" size={14} className="wm-chevron-icon" />
          </button>

          {profileOpen && (
            <div className="wm-profile-menu wm-fade-in" role="menu">
              <div className="wm-profile-menu-head">
                <strong>{profile.displayName}</strong>
                <small>{profile.email}</small>
                <span className="wm-badge-facility">{profile.facilityCode}</span>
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
                <span>Team Chat</span>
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
