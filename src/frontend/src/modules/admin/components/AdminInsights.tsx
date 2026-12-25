import { DashboardPanel, SummaryMeter } from '../../../components/dashboard/DashboardUI'
import type { AdminPage } from '../types/accessTypes'
import type { AdminDashboardActivity, AdminDashboardData } from '../types/types'
import { utcDateTime } from '../utils/dates'
import { AdminIcon, type AdminIconId } from './AdminIcon'

export function LowStockSummary({ data }: { data: AdminDashboardData }) {
  const rows = data.lowStock.value
  return (
    <DashboardPanel
      title="Low-stock summary"
      subtitle="Low-stock distribution by location"
      className={`av-admin-low-stock${data.lowStock.available ? '' : ' is-unavailable'}`}
      accessory={
        <span
          className={`av-admin-attention${data.lowStock.available ? '' : ' is-unavailable'}`}
          role={data.lowStock.available ? undefined : 'status'}
        >
          <AdminIcon name={data.lowStock.available ? 'attention' : 'activity'} />
          {data.lowStock.available ? 'Attention' : 'Unavailable'}
        </span>
      }
    >
      {!data.lowStock.available ? (
        <p className="av-admin-unavailable" role="status">
          {data.lowStock.note}
        </p>
      ) : rows?.length ? (
        <>
          <div className="av-admin-low-stock-list">
            {rows.map((item, index) => (
              <SummaryMeter
                key={item.id}
                label={item.location}
                value={item.items}
                max={data.lowStock.scale ?? 1}
                displayValue={`${item.items} items`}
                tone={index === 0 ? 'warning' : 'teal'}
              />
            ))}
          </div>
          <p className="av-dashboard-sr-only">
            {data.lowStock.note} Bars use a display scale, not a reorder threshold.
          </p>
        </>
      ) : (
        <p className="av-admin-unavailable" role="status">
          No low-stock records were returned.
        </p>
      )}
    </DashboardPanel>
  )
}

export function TopSellers({ data }: { data: AdminDashboardData }) {
  const rows = data.topSellers.value
  return (
    <DashboardPanel
      title="Top sellers"
      subtitle="Sales source required for ranking"
      className="av-admin-top-sellers"
    >
      {!data.topSellers.available ? (
        <p className="av-admin-unavailable" role="status">
          {data.topSellers.note}
        </p>
      ) : rows?.length ? (
        <ul className="av-admin-seller-list">
          {rows.map((product, index) => (
            <li key={product.id}>
              <span
                className={`av-dashboard-icon-tile av-dashboard-icon-tile--${index === 0 ? 'teal' : 'blue'}`}
              >
                <AdminIcon name={index === 0 ? 'firstSeller' : 'seller'} />
              </span>
              <div className="av-admin-seller-copy">
                <strong>{product.name}</strong>
                <span>{product.sku}</span>
              </div>
              <SummaryMeter
                label={`${product.name} ranking`}
                value={product.percentage}
                max={data.topSellers.scale ?? 100}
                displayValue={`${product.percentage}%`}
                tone={index === 0 ? 'teal' : 'blue'}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="av-admin-unavailable" role="status">
          No sales ranking records were returned.
        </p>
      )}
    </DashboardPanel>
  )
}

function activityKind(item: AdminDashboardActivity) {
  if (item.kind) return item.kind
  if (item.category === 'inventory') return 'inventory'
  return item.category === 'purchasing' ? 'order' : 'permissions'
}

export function RecentActivity({ data }: { data: AdminDashboardData }) {
  return (
    <DashboardPanel
      title="Recent activity"
      subtitle={data.activityNote}
      className="av-admin-recent-activity"
    >
      {data.activity.length === 0 ? (
        <p className="av-admin-unavailable" role="status">
          No recorded audit activity yet.
        </p>
      ) : (
        <ul className="av-admin-activity-list">
          {data.activity.map((item) => (
            <ActivityRow key={item.id} item={item} />
          ))}
        </ul>
      )}
    </DashboardPanel>
  )
}

function ActivityRow({ item }: { item: AdminDashboardActivity }) {
  const kind = activityKind(item)
  const when = item.displayWhen ?? utcDateTime(item.occurredAtUtc)
  const description = item.description ?? `${item.category} · ${item.outcome}`
  if (kind === 'inventory')
    return (
      <li className="av-admin-activity-featured">
        <span className="av-dashboard-icon-tile av-dashboard-icon-tile--teal">
          <AdminIcon name="inventoryActivity" />
        </span>
        <div>
          <strong>{item.title}</strong>
          <p>{description}</p>
          <span className="av-admin-activity-time">
            <AdminIcon name="clock" />
            {when}
          </span>
        </div>
        <AdminIcon name="activityArrow" />
      </li>
    )
  return (
    <li className="av-admin-activity-compact">
      <AdminIcon name={kind === 'order' ? 'orderActivity' : 'permissionActivity'} />
      <strong>{item.title}</strong>
      <span>
        {description} · {when}
      </span>
    </li>
  )
}

const quickActions: { label: string; description: string; icon: AdminIconId; page: AdminPage }[] = [
  { label: 'Manage users', description: 'Users', icon: 'manageUsers', page: 'users' },
  { label: 'Manage branches', description: 'Branches', icon: 'manageBranches', page: 'branches' },
  { label: 'Product catalog', description: 'Products', icon: 'productCatalog', page: 'products' },
  { label: 'Permissions', description: 'Roles', icon: 'permissions', page: 'roles' },
  { label: 'View reports', description: 'Reports', icon: 'viewReports', page: 'reports' },
  { label: 'Chat', description: 'Team messages', icon: 'chat', page: 'chat' },
]

export function QuickActions({ onNavigate }: { onNavigate: (page: AdminPage) => void }) {
  return (
    <DashboardPanel
      title="Quick actions"
      subtitle="Open an Admin workflow"
      className="av-admin-quick-actions"
    >
      <div className="av-admin-quick-action-grid">
        {quickActions.map(({ label, description, icon, page }) => (
          <button key={page} type="button" aria-label={label} onClick={() => onNavigate(page)}>
            <span className="av-dashboard-icon-tile">
              <AdminIcon name={icon} />
            </span>
            <span>
              <strong>{label}</strong>
              <small>{description}</small>
            </span>
            <AdminIcon name="actionArrow" className="av-admin-action-arrow" />
          </button>
        ))}
      </div>
    </DashboardPanel>
  )
}
