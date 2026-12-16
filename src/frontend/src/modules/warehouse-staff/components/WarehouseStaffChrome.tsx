import { useState, type ReactNode } from 'react'
import { SharedSidebar, type PortalNavigationItem } from '../../shared/navigation/SharedSidebar'
import { SharedTopbar } from '../../shared/navigation/SharedTopbar'
import { SharedNotifications } from '../../shared/navigation/SharedNotifications'
import { WarehouseIcon } from './WarehouseStaffIcons'
import { useWarehouseStaff, type WarehouseStaffPage } from '../data/warehouseStaffStore'
import { ZoneFilterModal } from './WarehouseStaffPopups'

const navigationMenu: readonly PortalNavigationItem<WarehouseStaffPage>[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'scan', label: 'Scan Product', icon: 'scan' },
  { id: 'sop', label: 'SOP Audits', icon: 'requests' },
  { id: 'kpi', label: 'KPI', icon: 'reports' },
  { id: 'locations', label: 'Locations', icon: 'inventory' },
  { id: 'exceptions', label: 'Exceptions', icon: 'exceptions' },
  { id: 'profile', label: 'Profile', icon: 'profile' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
  { id: 'chat', label: 'Chat', icon: 'chat' },
]

export function WarehouseStaffSidebar({
  page, setPage, onLogout, mobileOpen, setMobileOpen,
}: {
  page: WarehouseStaffPage
  setPage: (p: WarehouseStaffPage) => void
  onLogout: () => void
  mobileOpen: boolean
  setMobileOpen: (v: boolean) => void
}) {
  const { isRealMode } = useWarehouseStaff()
  const [supportOpen, setSupportOpen] = useState(false)

  return (
    <>
      {mobileOpen && (
        <button
          className="ws-sidebar-backdrop"
          aria-label="Close sidebar"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside className={`ws-sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="ws-brand">
          <img className="ws-brand-logo" src="/figma-assets/aurevix-logo.png" alt="AUREVIX logo" />
          <div className="ws-brand-copy">
            <strong>AUREVIX</strong>
            <small>INVENTORY MANAGEMENT</small>
          </div>
          <button
            type="button"
            className="ws-close-mobile"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            ×
          </button>
        </div>

        <nav aria-label="Warehouse Staff navigation" className="ws-nav">
          {navigationMenu.map((item) => {
            const isActive = page === item.id
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                className={`ws-nav-link ${isActive ? 'active' : ''}`}
                onClick={() => {
                  setPage(item.id)
                  setMobileOpen(false)
                }}
              >
                {isActive && <div className="ws-active-rail" />}
                <WarehouseIcon name={item.icon} size={19} />
                <span>{item.label}</span>{item.id === 'chat' && <ChatUnreadBadge />}
              </button>
            )
          })}
        </nav>

        <div className="ws-sidebar-bottom">
          <div className="ws-support-card">
            <div className="ws-support-card-head">
              <WarehouseIcon name="help" size={18} />
              <span>Need Help?</span>
            </div>
            <p>{isRealMode ? 'Contact a manager in private chat.' : 'Check our documentation or contact support.'}</p>
            <button type="button" onClick={() => {
              if (isRealMode) { setPage('chat'); setMobileOpen(false) }
              else setSupportOpen(true)
            }}>
              {isRealMode ? 'Open chat' : 'Get Support'}
            </button>
          </div>

          <button className="ws-logout-btn" onClick={onLogout} type="button">
            <WarehouseIcon name="logout" size={19} />
            <span>Logout</span>
          </button>
        </div>

        {supportOpen && <SupportInfoModal onClose={() => setSupportOpen(false)} />}
      </aside>
    </>
  )
}

export function WarehouseStaffHeader({
  username,
  theme,
  onThemeChange,
  onLogout,
  onNavigate,
  onProduct,
  onMenu,
}: {
  username: string
  theme: 'light' | 'dark'
  onThemeChange: (v: 'light' | 'dark') => void
  onLogout: () => void
  onNavigate: (p: WarehouseStaffPage) => void
  onProduct: (sku: string) => void
  onMenu: () => void
  mobileOpen: boolean
}) {
  const { profile, products, notifications, unreadCount, markNotificationsAllRead, dismissNotification, isRealMode, notificationsEnabled } =
    useWarehouseStaff()
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [search, setSearch] = useState('')
  const searchInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 's' || e.key.toLowerCase() === 'k')) {
        e.preventDefault()
        searchInputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])

  const q = search.trim().toLowerCase()
  const suggestions = q
    ? navigationMenu.filter((x) => x.label.toLowerCase().includes(q)).slice(0, 4)
    : []
  const skuMatches = q
    ? products
        .filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.barcode.toLowerCase().includes(q))
        .slice(0, 3)
    : []

  return (
    <header className="ws-header">
      <button className="ws-menu-btn" type="button" aria-label="Open navigation" onClick={onMenu}>
        <WarehouseIcon name="menu" size={22} />
      </button>

      <div className="ws-header-title">
        <strong>{isRealMode ? profile.facility || 'Warehouse' : 'Central Warehouse'}</strong>
        <span>Multi-branch inventory management</span>
      </div>

      <div className="ws-search-bar">
        <WarehouseIcon name="search" size={18} />
        <input
          ref={searchInputRef}
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search products or pages…"
          aria-label="Global search"
        />
        <kbd>Ctrl+S</kbd>

        {(suggestions.length > 0 || skuMatches.length > 0) && (
          <div className="ws-search-dropdown">
            {suggestions.map((item) => (
              <button
                type="button"
                key={item.id}
                onClick={() => {
                  onNavigate(item.id)
                  setSearch('')
                }}
              >
                <span>{item.label}</span>
                <small style={{ color: 'var(--ws-muted)' }}>Warehouse Page</small>
              </button>
            ))}
            {skuMatches.map((sku) => (
              <button
                type="button"
                key={sku.sku}
                onClick={() => {
                  onProduct(sku.sku)
                  setSearch('')
                }}
              >
                <span>{sku.name} ({sku.sku})</span>
                <small style={{ color: 'var(--ws-muted)' }}>{sku.stock} units · Scan</small>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="ws-header-actions">
        {/* Notifications Button & Dropdown */}
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            className="ws-icon-btn"
            onClick={() => {
              setNotifOpen(!notifOpen)
              setUserMenuOpen(false)
            }}
            aria-label="Open notifications"
            aria-expanded={notifOpen}
          >
            <WarehouseIcon name="bell" size={21} />
            {unreadCount > 0 && <span className="ws-badge-indicator">{unreadCount}</span>}
          </button>

          {notifOpen && (
            <div className="ws-notifications-flyout">
              <div className="ws-notif-header">
                <div className="ws-notif-title-group">
                  <strong>Notifications</strong>
                  <span className="ws-notif-count-pill">{unreadCount} new</span>
                </div>
                <button
                  type="button"
                  className="ws-notif-close-btn"
                  onClick={() => setNotifOpen(false)}
                  aria-label="Close notifications"
                >
                  ×
                </button>
              </div>

              <div className="ws-notif-subtitle">
                Updates for {isRealMode ? profile.displayName : profile.firstName} · {isRealMode ? profile.facility : 'Central Warehouse'}
              </div>

              <div className="ws-notif-divider" />

              {notifications.length === 0 ? (
                <div className="ws-notif-empty">{notificationsEnabled ? 'No notifications at this time.' : 'Warehouse notifications are turned off in Settings.'}</div>
              ) : (
                <div className="ws-notif-items">
                  {notifications.map((n) => (
                    <article key={n.id} className={`ws-notif-item ${n.read ? 'read' : ''}`}>
                      <div
                        className="ws-notif-accent-strip"
                        style={{ backgroundColor: n.categoryAccent }}
                      />
                      <div className="ws-notif-symbol" style={{ color: n.categoryAccent }}>
                        {n.symbol}
                      </div>
                      <div className="ws-notif-body">
                        <strong>{n.title}</strong>
                        <p>{n.detail}</p>
                        <time>{n.time}</time>
                      </div>
                      <button
                        type="button"
                        onClick={() => dismissNotification(n.id)}
                        style={{
                          background: 'transparent',
                          border: 0,
                          color: 'var(--ws-muted)',
                          fontSize: '16px',
                          cursor: 'pointer',
                        }}
                        aria-label="Dismiss"
                      >
                        ×
                      </button>
                    </article>
                  ))}
                </div>
              )}

              <div className="ws-notif-footer">
                <span>
                  {unreadCount === 0
                    ? 'All caught up'
                    : `You have ${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}`}
                </span>
                {unreadCount > 0 && (
                  <button type="button" disabled={isRealMode && !unreadCount} onClick={markNotificationsAllRead}>
                    Mark all as read
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Theme Toggle Button */}
        <button
          type="button"
          className="ws-icon-btn"
          onClick={() => onThemeChange(theme === 'light' ? 'dark' : 'light')}
          aria-label="Toggle dark theme"
          title={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} mode`}
        >
          <WarehouseIcon name={theme === 'light' ? 'sun' : 'moon'} size={21} />
        </button>

        {/* User Profile Menu */}
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            className="ws-user-trigger"
            onClick={() => {
              setUserMenuOpen(!userMenuOpen)
              setNotifOpen(false)
            }}
            aria-expanded={userMenuOpen}
          >
            <span className="ws-avatar-circle">
              {profile.photo ? (
                <img src={profile.photo} alt={profile.displayName} />
              ) : (
                `${profile.firstName?.[0] ?? ''}${profile.lastName?.[0] ?? ''}`.toUpperCase() || 'WS'
              )}
            </span>
            <span className="ws-user-info">
              <strong>{profile.displayName}</strong>
              <small>Warehouse Staff</small>
            </span>
            <WarehouseIcon name="chevron" size={16} />
          </button>

          {userMenuOpen && (
            <div className="ws-user-popover">
              <div className="ws-user-popover-meta">
                <strong>{profile.displayName}</strong>
                <small>Signed in as {username}</small>
              </div>
              <button
                type="button"
                onClick={() => {
                  onNavigate('profile')
                  setUserMenuOpen(false)
                }}
              >
                View Profile
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigate('settings')
                  setUserMenuOpen(false)
                }}
              >
                Account Settings
              </button>
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen(false)
                  onLogout()
                }}
                style={{ color: '#ef4444' }}
              >
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}

export function WarehouseStaffTitle({
  eyebrow,
  title,
  description,
  facility = 'Central Warehouse  ▾',
  children,
}: {
  eyebrow?: string
  title: string
  description: string
  facility?: string
  children?: ReactNode
}) {
  const { isRealMode, profile } = useWarehouseStaff()
  const [zoneModalOpen, setZoneModalOpen] = useState(false)
  const [activeZone, setActiveZone] = useState('All')

  return (
    <div className="ws-title-row">
      <div>
        {eyebrow && <span className="ws-eyebrow">WAREHOUSE WORKSPACE / {eyebrow.toUpperCase()}</span>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>

      {children ?? (isRealMode ? <span className="ws-location-chip">
        <WarehouseIcon name="pin" size={16} /> {profile.facility || 'Warehouse'}
      </span> : (
        <>
          <button
            type="button"
            className="ws-location-chip"
            onClick={() => setZoneModalOpen(true)}
            title="Filter by warehouse zone"
          >
            <WarehouseIcon name="pin" size={16} />
            <span>{facility}</span>
          </button>
          {zoneModalOpen && (
            <ZoneFilterModal
              selectedZone={activeZone}
              onSelectZone={(z) => setActiveZone(z)}
              onClose={() => setZoneModalOpen(false)}
            />
          )}
        </>
      ))}
    </div>
  )
}

export function WarehouseStaffMetrics({
  cards,
}: {
  cards: {
    title: string
    value: string
    caption: string
    accentColor: string // hex
  }[]
}) {
  return (
    <div className="ws-metrics-grid">
      {cards.map((c) => (
        <article className="ws-metric-card" key={c.title}>
          <div className="ws-metric-accent" style={{ backgroundColor: c.accentColor }} />
          <span className="ws-metric-label">{c.title}</span>
          <strong className="ws-metric-number">{c.value}</strong>
          <span className="ws-metric-caption">{c.caption}</span>
        </article>
      ))}
    </div>
  )
}

export function WarehouseStaffPanel({
  title,
  description,
  children,
  extra,
}: {
  title: string
  description?: string
  children: ReactNode
  extra?: ReactNode
}) {
  return (
    <section className="ws-panel">
      <div className="ws-panel-header">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {extra}
      </div>
      {children}
    </section>
  )
}

export function WarehouseStaffFacilityBanner() {
  const { profile, isRealMode, username } = useWarehouseStaff()

  return (
    <section className="ws-facility-banner" aria-label="Warehouse staff facility overview">
      <div className="ws-facility-shield" aria-hidden="true">
        <img src="/figma-assets/warehouse/banner-shield.svg" alt="" width={13} height={16} />
      </div>

      {!isRealMode && <div className="ws-facility-photo-box">
        <img
          src="/figma-assets/warehouse/central-warehouse.png"
          alt="Central Warehouse Facility"
          className="ws-facility-img"
        />
      </div>
      }
      <div className="ws-facility-body">
        <div className="ws-facility-head-row">
          <div className="ws-facility-title-line">
            <h2 className="ws-facility-name">{isRealMode ? profile.facility || 'Warehouse' : 'Central Warehouse'}</h2>
            <span className="ws-facility-active-pill">{isRealMode ? 'Warehouse Staff' : 'Active Shift'}</span>
          </div>
          <span className="ws-facility-id">
            {isRealMode ? profile.displayName : <>Warehouse ID: WH_001 · {profile.displayName} ({profile.employeeId})</>}
          </span>
        </div>

        <div className="ws-facility-grid">
          <div className="ws-facility-stat-col">
            <div className="ws-stat-icon-wrap">
              <WarehouseIcon name="locations" size={22} />
            </div>
            <div className="ws-stat-copy">
              <span className="ws-stat-label">Primary Location</span>
            <span className="ws-stat-value">{isRealMode ? profile.facility || '—' : 'No78/2/B, Wellawaththa, Colombo'}</span>
            </div>
          </div>

          <div className="ws-facility-stat-col">
            <div className="ws-stat-icon-wrap">
              <WarehouseIcon name="clock" size={21} />
            </div>
            <div className="ws-stat-copy">
              <span className="ws-stat-label">Operational Shift</span>
            <span className="ws-stat-value">{profile.shift || '—'}</span>
            </div>
          </div>

          <div className="ws-facility-stat-col">
            <div className="ws-stat-icon-wrap">
              <WarehouseIcon name="pin" size={21} />
            </div>
            <div className="ws-stat-copy">
              <span className="ws-stat-label">Assigned Zones</span>
            <span className="ws-stat-value">{profile.assignedZones || '—'}</span>
            </div>
          </div>

          <div className="ws-facility-stat-col">
            <div className="ws-stat-icon-wrap">
              <WarehouseIcon name="user" size={21} />
            </div>
            <div className="ws-stat-copy">
            <span className="ws-stat-label">{isRealMode ? 'Username' : 'Shift Supervisor'}</span>
            <span className="ws-stat-value">{isRealMode ? username : 'Sahiru Sheyan (Manager)'}</span>
            </div>
          </div>

          <div className="ws-facility-stat-col">
            <div className="ws-stat-icon-wrap">
              <WarehouseIcon name="calendar" size={21} />
            </div>
            <div className="ws-stat-copy">
            <span className="ws-stat-label">{isRealMode ? 'Employee ID' : 'Facility Hours'}</span>
            <span className="ws-stat-value">{isRealMode ? profile.employeeId || '—' : '8.00A.M - 8.00P.M'}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
