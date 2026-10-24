import { BranchIcon, type BranchIconName } from './BranchIcon'

export const branchNavigation: { id: string; label: string; icon: BranchIconName }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'inventory', label: 'Inventory', icon: 'inventory' },
  { id: 'requests', label: 'Requests', icon: 'requests' },
  { id: 'history', label: 'History', icon: 'history' },
  { id: 'exceptions', label: 'Exceptions', icon: 'exceptions' },
  { id: 'reports', label: 'Reports', icon: 'reports' },
  { id: 'staff', label: 'Staff Details', icon: 'staff' },
  { id: 'profile', label: 'Profile', icon: 'profile' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
  { id: 'chat', label: 'Chat', icon: 'chat' },
]

export type BranchPage = (typeof branchNavigation)[number]['id']

export function BranchSidebar({ activePage, onNavigate, onLogout, mobileOpen, onMobileClose }: {
  activePage: BranchPage
  onNavigate: (page: BranchPage) => void
  onLogout: () => void
  mobileOpen: boolean
  onMobileClose: () => void
}) {
  return <>
    {mobileOpen && <button aria-label="Close sidebar" className="bm-backdrop" onClick={onMobileClose} />}
    <aside className={`bm-sidebar${mobileOpen ? ' bm-sidebar--open' : ''}`}>
      <div className="bm-brand">
        <img src="/figma-assets/aurevix-logo.png" alt="AUREVIX" />
        <div><strong>AUREVIX</strong><span>INVENTORY MANAGEMENT</span></div>
        <button className="bm-mobile-close" type="button" onClick={onMobileClose} aria-label="Close navigation"><BranchIcon name="close" /></button>
      </div>
      <nav className="bm-navigation" aria-label="Branch Manager navigation">
        {branchNavigation.map(({ id, label, icon }) => (
          <button key={id} type="button" className={`bm-nav-item${activePage === id ? ' bm-nav-item--active' : ''}`}
            aria-current={activePage === id ? 'page' : undefined} onClick={() => { onNavigate(id); onMobileClose() }}>
            <BranchIcon name={icon} size={20}/><span>{label}</span>
          </button>
        ))}
      </nav>
      <div className="bm-sidebar-footer">
        <div className="bm-help"><div className="bm-help-title"><BranchIcon name="help" size={21}/><strong>Need Help?</strong></div>
          <p>Check our documentation or contact support.</p><button type="button" disabled title="Support is not connected in this frontend demo">Get Support</button>
        </div>
        <button className="bm-logout" type="button" onClick={onLogout}><BranchIcon name="logout" size={21}/>Logout</button>
      </div>
    </aside>
  </>
}
