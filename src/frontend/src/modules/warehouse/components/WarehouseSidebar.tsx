import { SharedSidebar, type PortalNavigationItem } from '../../shared/navigation/SharedSidebar'
import type { PortalIconName } from '../../shared/navigation/PortalIcon'
import { warehouseNavigation } from './warehouseNav'
import type { WarehousePage } from '../types/warehouseTypes'

const icons: Record<WarehousePage, PortalIconName> = {
  home: 'home',
  inventory: 'inventory',
  requests: 'requests',
  adjustments: 'inventory',
  locations: 'inventory',
  exceptions: 'exceptions',
  sop: 'requests',
  kpi: 'reports',
  staff: 'staff',
  history: 'history',
  reports: 'reports',
  profile: 'profile',
  settings: 'settings',
  chat: 'chat',
}
const items: PortalNavigationItem<WarehousePage>[] = warehouseNavigation.map((item) => ({
  id: item.id,
  label: item.label,
  icon: icons[item.id],
}))

export function WarehouseSidebar({
  activePage,
  onNavigate,
  onLogout,
  mobileOpen,
  onMobileClose,
}: {
  activePage: WarehousePage
  onNavigate: (p: WarehousePage) => void
  onLogout: () => void
  mobileOpen: boolean
  onMobileClose: () => void
}) {
  return (
    <SharedSidebar
      role="Warehouse Manager"
      items={items}
      activePage={activePage}
      onNavigate={onNavigate}
      onLogout={onLogout}
      mobileOpen={mobileOpen}
      onMobileClose={onMobileClose}
      navClassName="wm-nav"
      itemClassName={(active) => 'wm-nav-item' + (active ? ' active' : '')}
      logoutClassName="wm-logout-btn"
    />
  )
}
