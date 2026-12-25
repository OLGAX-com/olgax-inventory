import type { User } from '../../../services/auth'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import { SharedSidebar, type PortalNavigationItem } from '../../shared/navigation/SharedSidebar'
import { SharedTopbar } from '../../shared/navigation/SharedTopbar'
import { usePortalPageSearch } from '../../shared/navigation/usePortalPageSearch'
import {
  SharedNotifications,
  type PortalNotification,
} from '../../shared/navigation/SharedNotifications'
import type { AdminDashboardData } from '../types/types'
import type { AdminPage } from '../types/accessTypes'

const navigation: readonly PortalNavigationItem<AdminPage>[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'home' },
  { id: 'products', label: 'Products', icon: 'inventory' },
  { id: 'users', label: 'Users & Roles', icon: 'staff' },
  { id: 'branches', label: 'Branches', icon: 'inventory' },
  { id: 'reports', label: 'Reports', icon: 'reports' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
  { id: 'chat', label: 'Chat', icon: 'chat' },
]
const parentPage: Partial<Record<AdminPage, AdminPage>> = {
  references: 'products',
  roles: 'users',
  'audit-logs': 'reports',
}

export function AdminSidebar({
  onLogout,
  activePage = 'dashboard',
  onNavigate,
  mobileOpen = false,
  onMobileClose = () => {},
}: {
  onLogout: () => void
  activePage?: AdminPage
  onNavigate?: (page: AdminPage) => void
  assetTheme?: DashboardTheme
  mobileOpen?: boolean
  onMobileClose?: () => void
}) {
  const navigate = (page: AdminPage) => {
    if (page !== activePage) {
      onNavigate?.(page)
      return
    }
    const content = document.getElementById('admin-dashboard-content')
    content?.scrollIntoView({ block: 'start' })
    content?.focus({ preventScroll: true })
  }
  return (
    <SharedSidebar
      role="Admin"
      items={navigation.map((item) => ({
        ...item,
        disabled: !onNavigate && item.id !== 'dashboard',
      }))}
      activePage={parentPage[activePage] ?? activePage}
      onNavigate={navigate}
      onLogout={onLogout}
      mobileOpen={mobileOpen}
      onMobileClose={onMobileClose}
      navClassName="av-admin-nav"
    />
  )
}

export function AdminHeader({
  user,
  isDemo = true,
  theme,
  onThemeChange,
  onLogout,
  onNavigate,
  mobileOpen,
  onMenuClick = () => {},
  dashboard,
  dashboardError = false,
}: {
  user: User
  isDemo?: boolean
  theme: DashboardTheme
  onThemeChange: (theme: DashboardTheme) => void
  onLogout: () => void
  assetTheme?: DashboardTheme
  onNavigate?: (page: AdminPage) => void
  mobileOpen?: boolean
  onMenuClick?: () => void
  dashboard?: AdminDashboardData
  dashboardError?: boolean
}) {
  const pageSearch = usePortalPageSearch(
    navigation,
    (page) => onNavigate?.(page),
    'Search admin pages',
  )
  const items: PortalNotification[] = []
  const locations = dashboard?.lowStock.available ? (dashboard.lowStock.value ?? []) : []
  for (const location of locations.filter((entry) => entry.items > 0)) {
    items.push({
      id: 'low-' + location.id,
      title: 'Low stock · ' + location.location,
      detail: location.items + ' items require attention.',
      active: true,
      icon: 'inventory',
      onOpen: onNavigate ? () => onNavigate('dashboard') : undefined,
    })
  }
  if (
    !items.length &&
    dashboard?.lowStockItems.available &&
    (dashboard.lowStockItems.value ?? 0) > 0
  ) {
    items.push({
      id: 'low-summary',
      title: 'Low stock',
      detail: dashboard.lowStockItems.value + ' items require attention.',
      active: true,
      icon: 'inventory',
      onOpen: onNavigate ? () => onNavigate('dashboard') : undefined,
    })
  }
  return (
    <SharedTopbar
      title="Admin Workspace"
      subtitle="Administration · AUREVIX HQ"
      role="Admin"
      username={user.username}
      theme={theme}
      onThemeChange={onThemeChange}
      onLogout={onLogout}
      onMenuClick={onMenuClick}
      mobileOpen={mobileOpen}
      search={{ ...pageSearch, disabled: !onNavigate, className: 'av-admin-search' }}
      notifications={({ closeAccount }) => (
        <SharedNotifications
          items={items}
          buttonClassName="av-admin-notifications"
          subtitle={isDemo ? 'Demo · Inventory overview' : 'Inventory overview and private chat'}
          onOpen={closeAccount}
          onChat={onNavigate ? () => onNavigate('chat') : undefined}
          notice={
            !dashboard
              ? dashboardError
                ? 'Inventory overview could not be loaded.'
                : 'Inventory overview is loading.'
              : !dashboard.lowStock.available && !dashboard.lowStockItems.available
                ? 'Inventory alerts are not available from the dashboard service.'
                : undefined
          }
        />
      )}
      accountActions={
        onNavigate
          ? [
              { label: 'View Profile', onClick: () => onNavigate('settings') },
              { label: 'Settings', onClick: () => onNavigate('settings') },
              { label: 'Private Chat', onClick: () => onNavigate('chat') },
            ]
          : []
      }
      menuClassName="av-admin-menu-toggle"
      themeClassName="av-admin-theme"
      accountClassName="av-admin-account"
      accountMenuClassName="av-admin-account-menu"
      accountLabel="Admin account menu"
    />
  )
}
