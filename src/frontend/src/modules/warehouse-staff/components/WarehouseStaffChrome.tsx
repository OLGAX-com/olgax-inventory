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
  return <SharedSidebar role="Warehouse Staff" items={navigationMenu} activePage={page}
    onNavigate={setPage} onLogout={onLogout} mobileOpen={mobileOpen}
    onMobileClose={() => setMobileOpen(false)} />
}

export function WarehouseStaffHeader({
  username, theme, onThemeChange, onLogout, onNavigate, onMenu, mobileOpen,
}: {
  username: string
  theme: 'light' | 'dark'
  onThemeChange: (v: 'light' | 'dark') => void
  onLogout: () => void
  onNavigate: (p: WarehouseStaffPage) => void
  onMenu: () => void
  mobileOpen: boolean
}) {
  const { profile, products, notifications, markNotificationsAllRead, dismissNotification,
    isRealMode, syncLoading, syncError, notificationsEnabled } = useWarehouseStaff()
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [notificationError, setNotificationError] = useState('')
  const term = search.trim().toLowerCase()
  const pages = term ? navigationMenu.filter(item => item.label.toLowerCase().includes(term)) : []
  const items = term ? products.filter(item => [item.name, item.sku, item.barcode].some(value => value.toLowerCase().includes(term))).slice(0, 3) : []
  const navigate = (page: WarehouseStaffPage) => { onNavigate(page); setSearch('') }
  const updateNotifications = async (update: () => Promise<void>) => {
    setBusy(true); setNotificationError('')
    try { await update() }
    catch { setNotificationError('Unable to update notifications. Please try again.') }
    finally { setBusy(false) }
  }
  return <SharedTopbar title="AUREVIX Central Warehouse" subtitle="Multi-branch inventory management"
    role="Warehouse Staff" username={username} displayName={profile.displayName} avatarUrl={profile.photo}
    theme={theme} onThemeChange={onThemeChange} onLogout={onLogout} onMenuClick={onMenu} mobileOpen={mobileOpen}
    search={{ value: search, onChange: setSearch, label: 'Global warehouse search', shortcut: 's',
      results: [
        ...pages.map(item => ({ id: 'page-' + item.id, label: item.label, detail: 'Page', onSelect: () => navigate(item.id) })),
        ...items.map(item => ({ id: 'sku-' + item.sku, label: item.name + ' (' + item.sku + ')', detail: item.stock + ' units · Scan', onSelect: () => navigate('scan') })),
      ], emptyMessage: 'No matching pages or items.' }}
    notifications={({ closeAccount }) => <SharedNotifications
      items={(notificationsEnabled ? notifications : []).map(item => ({ id: item.id, title: item.title, detail: item.detail, time: item.time,
        read: item.read, icon: 'bell', onDismiss: () => { void updateNotifications(() => dismissNotification(item.id)) } }))}
      subtitle={isRealMode ? 'Central Warehouse updates' : 'Demo · Central Warehouse updates'}
      notice={notificationError || (syncError ? 'Warehouse updates could not be refreshed.' : syncLoading ? 'Refreshing warehouse updates…' : !notificationsEnabled ? 'Warehouse notifications are turned off in Settings.' : undefined)}
      busy={busy} onOpen={closeAccount} onChat={() => navigate('chat')}
      onMarkAllRead={() => { void updateNotifications(markNotificationsAllRead) }} />}
    accountActions={[
      { label: 'View Profile', onClick: () => navigate('profile') },
      { label: 'Settings', onClick: () => navigate('settings') },
      { label: 'Private Chat', onClick: () => navigate('chat') },
    ]} />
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
  const [zoneModalOpen, setZoneModalOpen] = useState(false)
  const [activeZone, setActiveZone] = useState('All')

  return (
    <div className="ws-title-row">
      <div>
        {eyebrow && <span className="ws-eyebrow">WAREHOUSE WORKSPACE / {eyebrow.toUpperCase()}</span>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>

      {children ?? (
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
      )}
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
  const { profile } = useWarehouseStaff()

  return (
    <section className="ws-facility-banner" aria-label="Central Warehouse staff facility overview">
      <div className="ws-facility-shield" aria-hidden="true">
        <img src="/figma-assets/warehouse/banner-shield.svg" alt="" width={13} height={16} />
      </div>

      <div className="ws-facility-photo-box">
        <img
          src="/figma-assets/warehouse/central-warehouse.png"
          alt="Central Warehouse Facility"
          className="ws-facility-img"
        />
      </div>

      <div className="ws-facility-body">
        <div className="ws-facility-head-row">
          <div className="ws-facility-title-line">
            <h2 className="ws-facility-name">Central Warehouse</h2>
            <span className="ws-facility-active-pill">Active Shift</span>
          </div>
          <span className="ws-facility-id">
            Warehouse ID: WH_001 · {profile.displayName} ({profile.employeeId})
          </span>
        </div>

        <div className="ws-facility-grid">
          <div className="ws-facility-stat-col">
            <div className="ws-stat-icon-wrap">
              <WarehouseIcon name="locations" size={22} />
            </div>
            <div className="ws-stat-copy">
              <span className="ws-stat-label">Primary Location</span>
              <span className="ws-stat-value">No78/2/B, Wellawaththa, Colombo</span>
            </div>
          </div>

          <div className="ws-facility-stat-col">
            <div className="ws-stat-icon-wrap">
              <WarehouseIcon name="clock" size={21} />
            </div>
            <div className="ws-stat-copy">
              <span className="ws-stat-label">Operational Shift</span>
              <span className="ws-stat-value">{profile.shift}</span>
            </div>
          </div>

          <div className="ws-facility-stat-col">
            <div className="ws-stat-icon-wrap">
              <WarehouseIcon name="pin" size={21} />
            </div>
            <div className="ws-stat-copy">
              <span className="ws-stat-label">Assigned Zones</span>
              <span className="ws-stat-value">{profile.assignedZones}</span>
            </div>
          </div>

          <div className="ws-facility-stat-col">
            <div className="ws-stat-icon-wrap">
              <WarehouseIcon name="user" size={21} />
            </div>
            <div className="ws-stat-copy">
              <span className="ws-stat-label">Shift Supervisor</span>
              <span className="ws-stat-value">Sahiru Sheyan (Manager)</span>
            </div>
          </div>

          <div className="ws-facility-stat-col">
            <div className="ws-stat-icon-wrap">
              <WarehouseIcon name="calendar" size={21} />
            </div>
            <div className="ws-stat-copy">
              <span className="ws-stat-label">Facility Hours</span>
              <span className="ws-stat-value">8.00A.M - 8.00P.M</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
