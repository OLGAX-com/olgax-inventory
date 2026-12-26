import { useState } from 'react'
import { SharedNotifications } from '../../shared/navigation/SharedNotifications'
import { parsePageAndSectionTarget, scrollToTargetSection } from '../../shared/navigation/sectionFocus'
import { warehouseNavigation } from './warehouseNav'
import { useWarehouse, type WarehousePage } from '../data/warehouseStore'
import { SharedTopbar } from '../../shared/navigation/SharedTopbar'

const ALL_WAREHOUSE_PAGES: readonly WarehousePage[] = [
  'home', 'inventory', 'requests', 'adjustments', 'locations', 'exceptions',
  'sop', 'kpi', 'staff', 'history', 'reports', 'profile', 'settings', 'chat',
]

/**
 * Warehouse Manager top header featuring global search, notification bell with deep-link section
 * navigation + automatic dismiss, theme switcher, and profile actions.
 */
export function WarehouseHeader({
  username, theme, onThemeChange, onLogout, onNavigate, onMenuClick, mobileOpen, notificationOpenRef,
}: {
  username: string
  theme: 'light' | 'dark'
  onThemeChange: (t: 'light' | 'dark') => void
  onLogout: () => void
  onNavigate: (p: WarehousePage) => void
  onMenuClick: () => void
  mobileOpen?: boolean
  notificationOpenRef?: { current: (() => void) | null }
}) {
  const { profile, isRealMode, updatePreferences, products, notifications,
    markAllNotificationsRead, dismissNotification, notificationsEnabled, syncError } = useWarehouse()
  const [searchQuery, setSearchQuery] = useState('')
  const [notificationBusy, setNotificationBusy] = useState(false)
  const [notificationError, setNotificationError] = useState('')
  const updateNotifications = async (update: () => void | Promise<boolean>) => {
    setNotificationBusy(true); setNotificationError('')
    try {
      if (await update() === false) setNotificationError('Unable to update notifications. Please try again.')
    } catch { setNotificationError('Unable to update notifications. Please try again.') }
    finally { setNotificationBusy(false) }
  }
  const term = searchQuery.trim().toLowerCase()
  const pageMatches = term ? warehouseNavigation.filter(item => item.label.toLowerCase().includes(term)).slice(0, 4) : []
  const skuMatches = term ? products.filter(item => item.name.toLowerCase().includes(term) || item.sku.toLowerCase().includes(term)).slice(0, 3) : []
  const navigate = (page: WarehousePage) => { onNavigate(page); setSearchQuery('') }
  return <SharedTopbar title="AUREVIX Central Warehouse" subtitle="Multi-branch inventory management"
    role={profile.role || 'Warehouse Manager'} username={username} displayName={profile.displayName} avatarUrl={profile.photo}
    theme={theme} onThemeChange={next => {
      if (isRealMode) void updatePreferences({ themePreference: next }).catch(() => { /* Provider shows the error. */ })
      else onThemeChange(next)
    }} onLogout={onLogout} onMenuClick={onMenuClick} mobileOpen={mobileOpen}
    notifications={({ closeAccount }) => <SharedNotifications
      subtitle={isRealMode ? 'Location movement & alerts' : 'Demo · Location movement & alerts'}
      items={notifications.map(n => ({ id: n.id, title: n.title, detail: n.detail, time: n.time, read: n.read,
        icon: n.tone === 'red' || n.tone === 'amber' ? 'exceptions' : 'inventory',
        onOpen: () => {
          void updateNotifications(() => dismissNotification(n.id))
          if (n.page) {
            const { page, section } = parsePageAndSectionTarget(n.page, ALL_WAREHOUSE_PAGES, 'home')
            navigate(page)
            scrollToTargetSection('wm-section-', section)
          }
        },
        onDismiss: () => { void updateNotifications(() => dismissNotification(n.id)) } }))}
      notice={notificationError || (syncError ? 'Warehouse updates could not be refreshed.' : isRealMode && !notificationsEnabled ? 'Warehouse notifications are turned off in Settings.' : undefined)}
      busy={notificationBusy} openTriggerRef={notificationOpenRef} onMarkAllRead={() => { void updateNotifications(markAllNotificationsRead) }} onOpen={closeAccount} onChat={() => navigate('chat')} />}
    themeLabel={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
    accountLabel="User profile menu"
    search={{ value: searchQuery, onChange: setSearchQuery, label: 'Global warehouse search', shortcut: 's',
      results: [
        ...pageMatches.map(item => ({ id: `page-${item.id}`, label: item.label, detail: 'Page', onSelect: () => navigate(item.id) })),
        ...skuMatches.map(item => ({ id: `sku-${item.sku}`, label: `${item.name} (${item.sku})`, detail: `${item.stock} units`, onSelect: () => navigate('inventory') })),
      ], emptyMessage: 'No matching pages or items.' }}
    accountActions={[
      { label: 'View Profile', onClick: () => navigate('profile') },
      { label: 'Settings', onClick: () => navigate('settings') },
      { label: 'Private Chat', onClick: () => navigate('chat') },
    ]} />
}
