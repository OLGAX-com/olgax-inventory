import type { ReactNode } from 'react'
import type { User } from '../../../services/auth'
import type { PurchasingRoute, ScreenId } from '../types/domain'
import type { Theme } from '../types/types'
import { FigmaIcon } from './FigmaIcon'

function Brand({ mobile = false }: { mobile?: boolean }) {
  return <div className="p01-brand"><img src="/figma-assets/aurevix-logo.png" alt="AUREVIX" /><div><strong>AUREVIX</strong><span>PURCHASING {mobile ? 'WORKSPACE' : 'CLOUD'}</span></div></div>
}
export function PurchasingLayout({ user, theme, onThemeChange, onLogout, search, onSearch, children, screen = 'P01', searchEnabled = true, onNavigate, onNotifications, onReset, allowedScreens, realPilot = false }: {
  user: User; theme: Theme; onThemeChange: (theme: Theme) => void; onLogout: () => void
  search: string; onSearch: (search: string) => void; children: ReactNode; screen?: ScreenId; searchEnabled?: boolean; onNavigate?: (route: PurchasingRoute) => void; onNotifications?: () => void; onReset?: () => void; allowedScreens?: ScreenId[]; realPilot?: boolean
}) {
  const toggleTheme = () => onThemeChange(theme === 'light' ? 'dark' : 'light')
  const reviewOrders = () => document.getElementById('p01-orders')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const allNavigation = [
    ['Orders', 'orders', 'P01'], ['Low Stock', 'alerts', 'P02'], ['Reports', 'reports', 'P03'], ['Create PO', 'create', 'P04'], ['Suppliers', 'suppliers', 'P06'], ['Proposals', 'proposals', 'P07'], ['History', 'reports', 'P08'], ['Chat', 'chat', 'P09'], ['Settings', 'settings', 'P10Settings'], ['Delivery Tracking', 'delivery-navigation', 'P11'],
  ] as const
  const navigation = allNavigation.filter(([, , target]) => !allowedScreens || allowedScreens.includes(target))
  const bottomNavigation = ([['Orders', 'orders', 'P01'], ['Alerts', 'bell', 'P02'], ['Reports', 'reports', 'P03']] as const)
    .filter(([, , target]) => !allowedScreens || allowedScreens.includes(target))
  return <div className={`p01 p01--${theme}${screen === 'P09' ? ' p01--private-chat' : ''}`}>
    <aside className="p01-sidebar">
      <Brand /><p className="p01-workspace-label">WORKSPACE</p>
      <nav aria-label="Purchasing navigation">{navigation.map(([label, icon, target]) => <button key={label} className={(screen === target || screen === 'P05' && target === 'P01') ? 'p01-active' : ''} aria-current={screen === target ? 'page' : undefined}
        disabled={!onNavigate && target !== 'P01'} onClick={() => onNavigate ? onNavigate({ screen: target }) : reviewOrders()}>
        <FigmaIcon name={target === 'P10Settings' && screen === target ? 'settings-security-active' : icon} theme={theme} /><span>{label}</span></button>)}</nav>
      <div className="p01-support-account"><div className="p01-support"><h2>Need Help?</h2><p>Check our documentation or contact support.</p><button disabled title="Support integration is not available in this demo">Get Support</button></div>
        <button className="p01-logout" onClick={onLogout}><FigmaIcon name="logout" theme={theme} />Logout</button></div>
    </aside>
    <div className="p01-workspace">
      <header className="p01-header">
        <div className="p01-desktop-heading"><strong>{realPilot ? 'Purchasing workspace' : 'Colombo Purchasing Center'}</strong><span>{realPilot ? 'Draft workflow pilot' : 'Multi-branch inventory management'}</span></div>
        <div className="p01-mobile-brand"><Brand mobile /></div>
        <div className="p01-header-actions">
          <label className="p01-header-search"><FigmaIcon name="search" theme={theme} /><span className="p01-sr-only">Search current Purchasing list</span><input type="search" disabled={!searchEnabled} title={searchEnabled ? undefined : 'Search is available on Purchasing list screens'} placeholder="Search workspace..." value={search} onChange={e => onSearch(e.target.value)} /></label>
          <button className="p01-notifications" aria-label="Purchasing notifications" disabled={!onNotifications} onClick={onNotifications}><span className="p01-desktop-icon"><FigmaIcon name="bell" theme={theme} /></span><span className="p01-mobile-icon"><FigmaIcon name="alerts" theme={theme} mobile /></span></button>
          <button className="p01-theme" aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`} onClick={toggleTheme}><FigmaIcon name="theme" theme={theme} /></button>
          <details className="p01-profile"><summary aria-label="Account menu"><span className="p01-avatar"><FigmaIcon name="avatar" theme={theme} /></span><span className="p01-profile-copy"><strong>{user.username}</strong><span>Purchasing Manager</span></span><span className="p01-chevron"><FigmaIcon name="chevron" theme={theme} /></span><span className="p01-me">ME</span></summary>
            <div><p>{user.username}</p>{onReset && <button onClick={onReset}>Reset Demo Data</button>}<button onClick={onLogout}>Logout</button></div></details>
        </div>
      </header>
      {children}
      <button className="p01-mobile-theme" onClick={toggleTheme}>{theme === 'light' ? 'Dark preview' : 'Light preview'}</button>
    </div>
    <nav className="p01-bottom-nav" aria-label="Mobile purchasing navigation">
      {bottomNavigation.map(([label, icon, target]) => <button key={target} aria-current={screen === target ? 'page' : undefined} disabled={!onNavigate && target !== 'P01'} onClick={() => onNavigate ? onNavigate({ screen: target }) : reviewOrders()}><FigmaIcon name={icon} theme={theme} mobile /><span>{label}</span></button>)}
      <details><summary><FigmaIcon name="menu" theme={theme} mobile /><span>More</span></summary><div>{onNavigate && navigation.filter(([, , target]) => !bottomNavigation.some(([, , bottom]) => bottom === target)).map(([label, , target]) => <button key={target} onClick={event => { event.currentTarget.closest('details')?.removeAttribute('open'); onNavigate({ screen: target }) }}>{label}</button>)}<button onClick={toggleTheme}>Switch theme</button>{onReset && <button onClick={onReset}>Reset Demo Data</button>}<button onClick={onLogout}>Logout</button></div></details>
    </nav>
  </div>
}
