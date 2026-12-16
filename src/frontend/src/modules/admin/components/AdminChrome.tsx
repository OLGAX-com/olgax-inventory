import { ChatUnreadBadge } from '../../shared/chat/ChatUnreadBadge'
import { useState } from 'react'
import type { User } from '../../../services/auth'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import { AdminIcon } from './AdminIcon'
import type { AdminIconName } from '../assets/assets'
import type { AdminPage } from '../types/accessTypes'

const navigation: { label: string; icon: AdminIconName }[] = [
  { label: 'Dashboard', icon: 'dashboard' },
  { label: 'Products', icon: 'products' },
  { label: 'Users & Roles', icon: 'users' },
  { label: 'Branches', icon: 'branches' },
  { label: 'Reports', icon: 'reports' },
  { label: 'Settings', icon: 'settings' },
  { label: 'Chat', icon: 'chat' },
]

export function AdminSidebar({ onLogout, activePage = 'dashboard', onNavigate, assetTheme }: {
  onLogout: () => void; activePage?: AdminPage; onNavigate?: (page: AdminPage) => void; assetTheme?: DashboardTheme
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const productsActive = activePage === 'products' || activePage === 'references'
  const reportsActive = activePage === 'reports' || activePage === 'audit-logs'
  const navigate = (page: AdminPage) => {
    if (page !== activePage) { onNavigate?.(page); setMenuOpen(false); return }
    const content = document.getElementById('admin-dashboard-content')
    content?.scrollIntoView({ block: 'start' })
    content?.focus({ preventScroll: true })
    setMenuOpen(false)
  }
  return <>
    <div className="av-admin-brand">
      <img src="/figma-assets/aurevix-logo.png" width={44} height={44} alt="AUREVIX logo" />
      <div><strong>AUREVIX</strong><span>INVENTORY CLOUD</span></div>
      <button className="av-admin-menu-toggle" type="button" aria-expanded={menuOpen} aria-controls="admin-workspace-navigation" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? 'Close' : 'Menu'}</button>
    </div>
    <nav id="admin-workspace-navigation" className={`av-admin-nav${menuOpen ? ' av-admin-nav--open' : ''}`} aria-label="Admin navigation">
      <p className="av-admin-workspace-label">WORKSPACE</p>
      {navigation.map(({ label, icon }, index) => {
        const target = index === 0 ? 'dashboard' : index === 1 ? 'products' : index === 2 ? 'users' : index === 3 ? 'branches' : index === 4 ? 'reports' : index === 5 ? 'settings' : index === 6 ? 'chat' : null
        const enabled = target !== null && (target === 'dashboard' || !!onNavigate)
        const active = target === 'products' ? productsActive : target === 'users' ? activePage === 'users' || activePage === 'roles' : target === 'reports' ? reportsActive : target !== null && target === activePage
        return <button key={label} type="button" aria-current={active ? 'page' : undefined} disabled={!enabled}
          aria-describedby={enabled ? undefined : 'admin-navigation-note'} title={enabled ? undefined : `${label} is not available in this demo`} onClick={target ? () => navigate(target) : undefined}>
          <AdminIcon name={assetTheme && index === 0 ? 'dashboardInactive' : activePage === 'settings' && index === 5 ? 'settingsActive' : productsActive && index === 1 ? 'productsActive' : (productsActive || activePage === 'settings' || activePage === 'branches' || reportsActive || activePage === 'chat') && index === 2 ? 'usersInactive' : assetTheme && index === 2 ? 'usersActive' : reportsActive && index === 4 ? 'reportsActive' : activePage === 'branches' && index === 3 ? 'locationBranch' : icon} theme={assetTheme} /><span>{label}</span>{target === 'chat' && <ChatUnreadBadge />}
        </button>
      })}
      <p id="admin-navigation-note" className="av-dashboard-sr-only">Additional screens are not available in this demo.</p>
    </nav>
    <div className="av-admin-sidebar-footer"><button type="button" onClick={onLogout}><AdminIcon name="logout" theme={assetTheme} />Logout</button></div>
  </>
}

export function AdminHeader({ user, isDemo = true, theme, onThemeChange, onLogout, assetTheme }: {
  user: User
  isDemo?: boolean
  theme: DashboardTheme
  onThemeChange: (theme: DashboardTheme) => void
  onLogout: () => void
  assetTheme?: DashboardTheme
}) {
  return <>
    <div className="av-admin-header-title"><span>Administration</span><strong>Admin Workspace</strong></div>
    <label className="av-admin-search" title="Global search is not available in this demo">
      <AdminIcon name="search" theme={assetTheme} /><span className="av-dashboard-sr-only">Global search unavailable in this demo</span>
      <input type="search" placeholder="Search everything..." disabled />
    </label>
    <div className="av-admin-header-actions">
      <button className="av-admin-notifications" type="button" disabled aria-label="Notifications unavailable in this demo" title="Notifications are not available in this demo"><AdminIcon name="notifications" theme={assetTheme} /></button>
      <button className="av-admin-theme" type="button" aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`} onClick={() => onThemeChange(theme === 'light' ? 'dark' : 'light')}><AdminIcon name="theme" theme={assetTheme} /></button>
      <details className="av-admin-account">
        <summary aria-label="Admin account menu"><span className="av-admin-avatar">AD</span><span className="av-admin-account-label"><strong>Admin</strong><span>AUREVIX HQ</span></span><AdminIcon name="accountChevron" theme={assetTheme} /></summary>
        <div className="av-admin-account-menu"><strong>{user.username}</strong><p>{isDemo ? 'Demo Admin account' : 'Admin account'}</p><button type="button" onClick={onLogout}>Logout</button></div>
      </details>
    </div>
  </>
}
