import { useState, type ReactNode } from 'react'
import { SharedNotifications } from '../../shared/navigation/SharedNotifications'
import { parsePageAndSectionTarget, scrollToTargetSection } from '../../shared/navigation/sectionFocus'
import { SharedSidebar, type PortalNavigationItem } from '../../shared/navigation/SharedSidebar'
import { SharedTopbar } from '../../shared/navigation/SharedTopbar'
import { WarehouseIcon } from './WarehouseStaffIcons'
import { useWarehouseStaff, type WarehouseStaffPage } from '../data/warehouseStaffStore'
import { ZoneFilterModal } from './WarehouseStaffPopups'

const STAFF_PAGES: readonly WarehouseStaffPage[] = [
  'home', 'scan', 'requests', 'sop', 'kpi', 'locations', 'exceptions', 'profile', 'settings', 'chat',
]

const navigationMenu: readonly PortalNavigationItem<WarehouseStaffPage>[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'scan', label: 'Scan Product', icon: 'scan' },
  { id: 'requests', label: 'Branch Requests', icon: 'requests' },
  { id: 'sop', label: 'SOP Audits', icon: 'requests' },
  { id: 'kpi', label: 'KPI', icon: 'reports' },
  { id: 'locations', label: 'Locations', icon: 'inventory' },
  { id: 'exceptions', label: 'Exceptions', icon: 'exceptions' },
  { id: 'profile', label: 'Profile', icon: 'profile' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
  { id: 'chat', label: 'Chat', icon: 'chat' },
]

export function WarehouseStaffSidebar({
  page, setPage, onLogout, mobileOpen, onMobileClose,
}: {
  page: WarehouseStaffPage
  setPage: (page: WarehouseStaffPage) => void
  onLogout: () => void
  mobileOpen: boolean
  onMobileClose: () => void
}) {
  return <SharedSidebar role="Warehouse Staff" items={navigationMenu} activePage={page}
    onNavigate={setPage} onLogout={onLogout} mobileOpen={mobileOpen} onMobileClose={onMobileClose} />
}

/**
 * Warehouse Staff top header handling global SKU/page search, notification auto-dismiss on inspect,
 * and section-level deep navigation.
 */
export function WarehouseStaffHeader({
  username, theme, onThemeChange, onLogout, onNavigate, onProduct, onMenu, mobileOpen,
}: {
  username: string
  theme: 'light' | 'dark'
  onThemeChange: (theme: 'light' | 'dark') => void
  onLogout: () => void
  onNavigate: (page: WarehouseStaffPage) => void
  onProduct: (sku: string) => void
  onMenu: () => void
  mobileOpen: boolean
}) {
  const { profile, products, notifications, markNotificationsAllRead, dismissNotification,
    isRealMode, notificationsEnabled, syncError } = useWarehouseStaff()
  const [search, setSearch] = useState('')
  const [notificationBusy, setNotificationBusy] = useState(false)
  const [notificationError, setNotificationError] = useState('')

  async function updateNotifications(update: () => void | Promise<boolean>) {
    const failure = 'Unable to update notifications. Please try again.'
    setNotificationBusy(true)
    setNotificationError('')
    try {
      if (await update() === false) setNotificationError(failure)
    } catch {
      setNotificationError(failure)
    } finally {
      setNotificationBusy(false)
    }
  }

  const term = search.trim().toLowerCase()
  const pages = term ? navigationMenu.filter(item => item.label.toLowerCase().includes(term)).slice(0, 4) : []
  const matches = term ? products.filter(product =>
    [product.name, product.sku, product.barcode].some(value => value?.toLowerCase().includes(term))
  ).slice(0, 3) : []
  const navigate = (page: WarehouseStaffPage) => {
    setSearch('')
    onNavigate(page)
  }

  const resolveStaffNotificationTarget = (
    rawPage?: string,
    title?: string
  ): { page: WarehouseStaffPage; section?: string } => {
    if (rawPage && rawPage.includes(':')) {
      const parsed = parsePageAndSectionTarget(rawPage, STAFF_PAGES, 'home')
      if (STAFF_PAGES.includes(parsed.page)) {
        return parsed
      }
    }
    const key = (rawPage || '').split(':')[0].trim().toLowerCase()
    const titleLower = (title || '').toLowerCase()
    if (key === 'exceptions' || titleLower.includes('exception')) {
      return {
        page: 'exceptions',
        section: titleLower.includes('instruction') ? 'exceptions-instructions' : 'exceptions-reports',
      }
    }
    if (key === 'requests' || titleLower.includes('request') || titleLower.includes('picking') || titleLower.includes('dispatch')) {
      return { page: 'requests' }
    }
    if (key === 'sop' || titleLower.includes('sop')) return { page: 'sop', section: 'sop-findings' }
    if (key === 'locations' || key === 'inventory' || titleLower.includes('relocat') || titleLower.includes('location')) {
      return { page: 'locations', section: 'locations-relocations' }
    }
    if (key === 'adjustments' || key === 'scan' || titleLower.includes('correction') || titleLower.includes('adjustment')) {
      return { page: 'scan', section: 'scan-rejected' }
    }
    if (key === 'kpi' || titleLower.includes('kpi')) return { page: 'kpi' }
    if (key === 'chat' || titleLower.includes('chat')) return { page: 'chat' }
    return { page: 'home', section: 'home-tasks' }
  }

  return <SharedTopbar
    title={isRealMode ? profile.facility || 'Central Warehouse' : 'Central Warehouse'}
    subtitle="Multi-branch inventory management"
    role="Warehouse Staff" username={username} displayName={profile.displayName} avatarUrl={profile.photo}
    theme={theme} onThemeChange={onThemeChange} onLogout={onLogout}
    onMenuClick={onMenu} mobileOpen={mobileOpen}
    search={{
      value: search, onChange: setSearch, label: 'Global search', shortcut: 's',
      results: [
        ...pages.map(page => ({
          id: 'page-' + page.id, label: page.label, detail: 'Page', onSelect: () => navigate(page.id),
        })),
        ...matches.map(product => ({
          id: 'sku-' + product.sku, label: product.name + ' (' + product.sku + ')',
          detail: product.stock + ' units · Scan Product',
          onSelect: () => { setSearch(''); onProduct(product.sku) },
        })),
      ],
      emptyMessage: 'No matching pages or products.',
    }}
    notifications={({ closeAccount }) => <SharedNotifications
      subtitle={isRealMode ? 'Warehouse updates and alerts' : 'Demo · Warehouse updates and alerts'}
      items={notifications.map(item => ({
        id: item.id, title: item.title, detail: item.detail, time: item.time, read: item.read,
        icon: 'bell',
        onOpen: () => {
          void updateNotifications(() => dismissNotification(item.id))
          const { page, section } = resolveStaffNotificationTarget(item.page, item.title)
          navigate(page)
          scrollToTargetSection('ws-section-', section)
        },
        onDismiss: () => { void updateNotifications(() => dismissNotification(item.id)) },
      }))}
      notice={notificationError || (syncError ? 'Warehouse updates could not be refreshed.'
        : !notificationsEnabled ? 'Warehouse notifications are turned off in Settings.' : undefined)}
      busy={notificationBusy} onOpen={closeAccount}
      onMarkAllRead={() => { void updateNotifications(markNotificationsAllRead) }}
      onChat={() => navigate('chat')}
    />}
    accountActions={[
      { label: 'View Profile', onClick: () => navigate('profile') },
      { label: 'Settings', onClick: () => navigate('settings') },
      { label: 'Private Chat', onClick: () => navigate('chat') },
    ]}
  />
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
        <WarehouseIcon name="pin" size={16} /> {profile.facility || 'Central Warehouse'}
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
  id,
  title,
  description,
  children,
  extra,
}: {
  id?: string
  title: string
  description?: string
  children: ReactNode
  extra?: ReactNode
}) {
  return (
    <section id={id} className="ws-panel" style={id ? { scrollMarginTop: '16px' } : undefined}>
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
  const { profile, zones = [], isRealMode, username } = useWarehouseStaff()

  const details = [
    { icon: 'locations', label: 'Location', value: 'No78/2/B, Wellawaththa, Colombo' },
    { icon: 'clock', label: 'Operational Shift', value: profile.shift || '8.00A.M - 8.00P.M' },
    {
      icon: 'pin',
      label: 'Assigned Zones',
      value: profile.assignedZones || (zones.length > 0 ? `${zones.length} Zones (A–J)` : 'Zones A–J · Central Warehouse'),
    },
    { icon: 'user', label: isRealMode ? 'Username' : 'Shift Supervisor', value: isRealMode ? (profile.displayName || username) : 'Sahiru Sheyan (Manager)' },
    { icon: 'calendar', label: isRealMode ? 'Employee ID' : 'Facility Hours', value: isRealMode ? (profile.employeeId || 'WH-STF-001') : '8.00A.M - 8.00P.M' },
  ] as const

  return (
    <section className="ws-facility-banner" aria-label="Central Warehouse staff facility overview">
      <div className="ws-facility-shield" aria-hidden="true">
        <img src="/figma-assets/warehouse/banner-shield.svg" alt="" width={13} height={16} />
      </div>
      <div className="ws-facility-photo-box">
        <img src="/figma-assets/warehouse/central-warehouse.png" alt="" className="ws-facility-img" />
      </div>
      <div className="ws-facility-body">
        <div className="ws-facility-head-row">
          <div className="ws-facility-title-line">
            <h2 className="ws-facility-name">{isRealMode ? profile.facility || 'Central Warehouse' : 'Central Warehouse'}</h2>
            <span className="ws-facility-active-pill">{isRealMode ? 'Warehouse Staff' : 'Active Shift'}</span>
          </div>
          <span className="ws-facility-id">
            {isRealMode
              ? 'Warehouse ID: WH_001 · Phone: 011 555 0198'
              : `Warehouse ID: WH_001 · ${profile.displayName} (${profile.employeeId})`}
          </span>
        </div>
        <div className="ws-facility-grid">
          {details.map(({ icon, label, value }) => (
            <div className="ws-facility-stat-col" key={label}>
              <div className="ws-stat-icon-wrap"><WarehouseIcon name={icon} size={22} /></div>
              <div className="ws-stat-copy">
                <span className="ws-stat-label">{label}</span>
                <span className="ws-stat-value">{value || '—'}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
