import { DashboardPanel, SummaryMeter } from '../../../components/dashboard/DashboardUI'
import type { AdminDashboardData } from '../types/types'
import type { AdminIconName } from '../assets/assets'
import type { AdminPage } from '../types/accessTypes'
import { AdminIcon } from './AdminIcon'

export function LowStockSummary({ data }: { data: AdminDashboardData }) {
  return <DashboardPanel title="Low-stock summary" subtitle="Low-stock distribution by location" className="av-admin-low-stock"
    accessory={<span className="av-admin-attention"><AdminIcon name="attention" />Attention</span>}>
    <div className="av-admin-low-stock-list">{data.lowStock.map((item, index) => <SummaryMeter key={item.id} label={item.location} value={item.items} max={data.lowStockScale} displayValue={`${item.items} items`} tone={index === 0 ? 'warning' : 'teal'} />)}</div>
    <p className="av-dashboard-sr-only">Fictional item counts. Bars use a visual scale of {data.lowStockScale} items, not a reorder threshold.</p>
  </DashboardPanel>
}

export function TopSellers({ data }: { data: AdminDashboardData }) {
  return <DashboardPanel title="Top sellers" subtitle="Example product ranking — sales source pending" className="av-admin-top-sellers">
    <ul className="av-admin-seller-list">{data.topSellers.map((product, index) => <li key={product.id}>
      <span className={`av-dashboard-icon-tile av-dashboard-icon-tile--${index === 0 ? 'teal' : 'blue'}`}><AdminIcon name={index === 0 ? 'firstSeller' : 'seller'} /></span>
      <div className="av-admin-seller-copy"><strong>{product.name}</strong><span>{product.sku}</span></div>
      <SummaryMeter label={`${product.name} illustrative ranking`} value={product.percentage} max={100} displayValue={`${product.percentage}%`} tone={index === 0 ? 'teal' : 'blue'} />
    </li>)}</ul>
  </DashboardPanel>
}

export function RecentActivity({ data }: { data: AdminDashboardData }) {
  return <DashboardPanel title="Recent activity" subtitle="Fictional activity · no live updates" className="av-admin-recent-activity">
    <ul className="av-admin-activity-list">{data.activity.map(item => item.kind === 'inventory'
      ? <li key={item.id} className="av-admin-activity-featured">
        <span className="av-dashboard-icon-tile av-dashboard-icon-tile--teal"><AdminIcon name="inventoryActivity" /></span>
        <div><strong>{item.title}</strong><p>{item.description}</p><span className="av-admin-activity-time"><AdminIcon name="clock" />{item.when}</span></div>
        <AdminIcon name="activityArrow" />
      </li>
      : <li key={item.id} className="av-admin-activity-compact"><AdminIcon name={item.kind === 'order' ? 'orderActivity' : 'permissionActivity'} /><strong>{item.title}</strong><span>{item.description} · {item.when}</span></li>)}</ul>
  </DashboardPanel>
}

const quickActions: { label: string; description: string; icon: AdminIconName }[] = [
  { label: 'Manage users', description: 'Users', icon: 'manageUsers' },
  { label: 'Manage branches', description: 'Branches', icon: 'manageBranches' },
  { label: 'Product catalog', description: 'Products', icon: 'productCatalog' },
  { label: 'Permissions', description: 'Roles', icon: 'permissions' },
  { label: 'View reports', description: 'Reports', icon: 'viewReports' },
  { label: 'Chat', description: 'Team messages', icon: 'chat' },
]

export function QuickActions({ onNavigate }: { onNavigate?: (page: AdminPage) => void }) {
  return <DashboardPanel title="Quick actions" subtitle="Available Admin workflows · other actions are unavailable" className="av-admin-quick-actions">
    <div className="av-admin-quick-action-grid">{quickActions.map(({ label, description, icon }) => {
      const target = label === 'Manage users' ? 'users' : label === 'Permissions' ? 'roles' : label === 'Manage branches' ? 'branches' : label === 'View reports' ? 'reports' : null
      const available = !!target && !!onNavigate
      return <button key={label} type="button" disabled={!available} aria-label={available ? label : `${label} — unavailable in this demo`} title={available ? undefined : `${label} is not available in this demo`} onClick={() => { if (target) onNavigate?.(target) }}>
      <span className="av-dashboard-icon-tile"><AdminIcon name={icon} /></span><span><strong>{label}</strong><small>{description}</small></span><AdminIcon name="actionArrow" className="av-admin-action-arrow" />
    </button>})}</div>
  </DashboardPanel>
}
