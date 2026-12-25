import { useState, type ReactNode } from 'react'
import type { User } from '../../../services/auth'
import type { PurchasingRoute, ScreenId } from '../types/domain'
import type { Theme } from '../types/types'
import { NavigationIcon } from './NavigationIcon'
import { SharedSidebar } from '../../shared/navigation/SharedSidebar'
import { SharedTopbar } from '../../shared/navigation/SharedTopbar'
import type { PortalIconName } from '../../shared/navigation/PortalIcon'
import {
  SharedNotifications,
  type PortalNotification,
} from '../../shared/navigation/SharedNotifications'
import { isPurchasingNavigationActive, visiblePurchasingNavigation } from './purchasingNavigation'

const avatar = new URL('../assets/light-avatar.svg', import.meta.url).href
const desktopLabels: Partial<Record<ScreenId, string>> = {
  P01: 'Orders',
  P02: 'Low Stock',
  P04: 'Create PO',
  P06: 'Suppliers',
  P07: 'Proposals',
  P11: 'Delivery Tracking',
}

const icons: Record<string, PortalIconName> = {
  P01: 'home',
  P02: 'exceptions',
  P03: 'reports',
  P04: 'requests',
  P05: 'requests',
  P06: 'staff',
  P07: 'requests',
  P08: 'history',
  P09: 'chat',
  P10Settings: 'settings',
  P11: 'history',
}

export function PurchasingLayout({
  user,
  theme,
  onThemeChange,
  onLogout,
  search,
  onSearch,
  children,
  screen = 'P01',
  searchEnabled = true,
  onNavigate,
  notificationItems = [],
  notificationNotice,
  onNotificationsOpen,
  onReset,
  allowedScreens,
  isRealMode = false,
}: {
  user: User
  theme: Theme
  onThemeChange: (theme: Theme) => void
  onLogout: () => void
  search: string
  onSearch: (search: string) => void
  children: ReactNode
  screen?: ScreenId
  searchEnabled?: boolean
  onNavigate?: (route: PurchasingRoute) => void
  notificationItems?: readonly PortalNotification[]
  notificationNotice?: string
  onNotificationsOpen?: () => void
  onReset?: () => void
  allowedScreens?: ScreenId[]
  isRealMode?: boolean
}) {
  const dashboard = screen === 'P01' && !!onNavigate
  const [mobileOpen, setMobileOpen] = useState(false)
  const [pageSearch, setPageSearch] = useState('')
  const searchValue = searchEnabled ? search : pageSearch
  const reviewOrders = () =>
    document.getElementById('p01-orders')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const navigation = visiblePurchasingNavigation(allowedScreens)
  const navigate = (target: ScreenId) => {
    if (onNavigate) onNavigate({ screen: target })
    else reviewOrders()
    setMobileOpen(false)
    setPageSearch('')
  }
  return (
    <div
      className={`portal-chrome portal-chrome--${theme} p01 p01--${theme}${dashboard ? ' p01-dashboard' : ''}${screen === 'P09' ? ' p01--private-chat' : ''}`}
    >
      <SharedSidebar
        brandSubtitle="PURCHASING CLOUD"
        role="Purchasing Manager"
        items={navigation.map((item) => ({
          id: item.target,
          label: item.label,
          icon: icons[item.target] ?? 'requests',
          customIcon: <NavigationIcon name={item.icon} />,
          shortLabel: desktopLabels[item.target],
          secondary: item.target === 'P05' || item.target === 'P08',
          active: isPurchasingNavigationActive(item, screen),
          disabled: !onNavigate && item.target !== 'P01',
          chat: item.target === 'P09',
        }))}
        activePage={screen}
        onNavigate={navigate}
        onLogout={onLogout}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
        className="p01-sidebar"
        logoutClassName="p01-logout"
      />
      <div className="p01-workspace">
        <SharedTopbar
          avatarUrl={avatar}
          title="Colombo Purchasing Center"
          subtitle="Multi-branch inventory management"
          role="Purchasing Manager"
          username={user.username}
          theme={theme}
          onThemeChange={onThemeChange}
          onLogout={onLogout}
          onMenuClick={() => setMobileOpen((value) => !value)}
          mobileOpen={mobileOpen}
          search={{
            value: searchValue,
            onChange: searchEnabled ? onSearch : setPageSearch,
            label: 'Search current Purchasing list',
            placeholder: searchEnabled ? 'Search workspace…' : 'Search pages…',
            className: 'p01-header-search',
            results: navigation
              .filter(
                (item) =>
                  (onNavigate || item.target === 'P01') &&
                  [item.label, desktopLabels[item.target]].some((label) =>
                    label?.toLowerCase().includes(searchValue.trim().toLowerCase()),
                  ),
              )
              .map((item) => ({
                id: item.target,
                label: item.label,
                detail: 'Page',
                onSelect: () => {
                  if (searchEnabled) onSearch('')
                  navigate(item.target)
                },
              })),
            emptyMessage: searchEnabled
              ? 'No matching pages. Search also filters the current list.'
              : 'No matching pages.',
          }}
          notifications={({ closeAccount }) => (
            <SharedNotifications
              items={notificationItems}
              buttonClassName="p01-notifications"
              subtitle={
                isRealMode
                  ? 'Supplier updates and private chat'
                  : 'Demo · Read-only fictional inbox'
              }
              notice={notificationNotice}
              onOpen={() => {
                closeAccount()
                onNotificationsOpen?.()
              }}
              onChat={
                onNavigate && navigation.some((item) => item.target === 'P09')
                  ? () => navigate('P09')
                  : undefined
              }
            />
          )}
          themeClassName="p01-theme"
          accountClassName="p01-profile"
          accountActions={[
            ...(onNavigate && navigation.some((item) => item.target === 'P10Settings')
              ? [
                  {
                    label: 'View Profile',
                    onClick: () => onNavigate({ screen: 'P10Settings', section: 'profile' }),
                  },
                  {
                    label: 'Settings',
                    onClick: () => onNavigate({ screen: 'P10Settings', section: 'security' }),
                  },
                ]
              : []),
            ...(onNavigate && navigation.some((item) => item.target === 'P09')
              ? [{ label: 'Private Chat', onClick: () => navigate('P09') }]
              : []),
            ...(onReset ? [{ label: 'Reset Demo Data', onClick: onReset }] : []),
          ]}
        />
        {children}
      </div>
    </div>
  )
}
