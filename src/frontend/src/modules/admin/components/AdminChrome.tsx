import { useState } from 'react'
import type { User } from '../../../services/auth'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import { AdminIcon } from './AdminIcon'
import type { AdminIconName } from '../assets'

const navigation: { label: string; icon: AdminIconName }[] = [
  { label: 'Dashboard', icon: 'dashboard' },
  { label: 'Products', icon: 'products' },
  { label: 'Users & Roles', icon: 'users' },
  { label: 'Branches', icon: 'branches' },
  { label: 'Reports', icon: 'reports' },
  { label: 'Settings', icon: 'settings' },
  { label: 'Chat', icon: 'chat' },
]

export function AdminSidebar({ onLogout }: { onLogout: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const overview = () => {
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
      {navigation.map(({ label, icon }, index) => <button key={label} type="button" aria-current={index === 0 ? 'page' : undefined} disabled={index !== 0}
        aria-describedby={index === 0 ? undefined : 'admin-navigation-note'} title={index === 0 ? undefined : `${label} is not available in this demo`} onClick={index === 0 ? overview : undefined}>
        <AdminIcon name={icon} /><span>{label}</span>
      </button>)}
      <p id="admin-navigation-note" className="av-dashboard-sr-only">Additional screens are not available in this demo.</p>
    </nav>
    <div className="av-admin-sidebar-footer"><button type="button" onClick={onLogout}><AdminIcon name="logout" />Logout</button></div>
  </>
}

export function AdminHeader({ user, theme, onThemeChange, onLogout }: {
  user: User
  theme: DashboardTheme
  onThemeChange: (theme: DashboardTheme) => void
  onLogout: () => void
}) {
  return <>
    <div className="av-admin-header-title"><span>Administration</span><strong>Admin Workspace</strong></div>
    <label className="av-admin-search" title="Global search is not available in this demo">
      <AdminIcon name="search" /><span className="av-dashboard-sr-only">Global search unavailable in this demo</span>
      <input type="search" placeholder="Search everything..." disabled />
    </label>
    <div className="av-admin-header-actions">
      <button className="av-admin-notifications" type="button" disabled aria-label="Notifications unavailable in this demo" title="Notifications are not available in this demo"><AdminIcon name="notifications" /></button>
      <button className="av-admin-theme" type="button" aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`} onClick={() => onThemeChange(theme === 'light' ? 'dark' : 'light')}><AdminIcon name="theme" /></button>
      <details className="av-admin-account">
        <summary aria-label="Admin account menu"><span className="av-admin-avatar">AD</span><span className="av-admin-account-label"><strong>Admin</strong><span>AUREVIX HQ</span></span><AdminIcon name="accountChevron" /></summary>
        <div className="av-admin-account-menu"><strong>{user.username}</strong><p>Demo Admin account</p><button type="button" onClick={onLogout}>Logout</button></div>
      </details>
    </div>
  </>
}
