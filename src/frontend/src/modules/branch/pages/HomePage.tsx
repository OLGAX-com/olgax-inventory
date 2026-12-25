import { pendingRequests } from '../real/managerRecords'
import type { Workspace } from '../real/branchApi'
import { demoBranch } from '../data/demoBranch'
import { BranchHomeIcon, type BranchHomeIconName } from '../components/BranchHomeIcon'
import { BranchOverview } from '../components/BranchOverview'
import { Panel, Status } from './Shared'
import { InventoryTrendChart } from '../components/InventoryTrendChart'
import type { BranchPage } from '../components/branchNavigation'
import '../styles/home.css'

const quickActions: {
  id: BranchPage
  title: string
  description: string
  icon: BranchHomeIconName
  tone: string
}[] = [
  {
    id: 'inventory',
    title: 'Replenish low stock',
    description: 'Milk · only 2 units left',
    icon: 'replenish',
    tone: 'amber',
  },
  {
    id: 'requests',
    title: 'Track warehouse requests',
    description: '7 branch requests pending',
    icon: 'requests',
    tone: 'blue',
  },
  {
    id: 'exceptions',
    title: 'Review stock exceptions',
    description: '3 damaged items need action',
    icon: 'exceptions',
    tone: 'red',
  },
]
const branchFields: { label: string; value: string; icon: BranchHomeIconName }[] = [
  { label: 'Location', value: demoBranch.address, icon: 'location' },
  { label: 'Phone', value: demoBranch.phone, icon: 'phone' },
  { label: 'Branch Manager', value: demoBranch.manager, icon: 'manager' },
  { label: 'Total Staff', value: demoBranch.staff, icon: 'staff' },
  { label: 'Opening Hours', value: demoBranch.openingHours, icon: 'clock' },
]

export function HomePage({
  onNavigate,
  workspace,
}: {
  workspace?: Workspace
  onNavigate?: (page: BranchPage) => void
}) {
  const go = (page: BranchPage) => onNavigate?.(page)
  const branch = workspace?.member ?? demoBranch
  const low =
    workspace?.stocks.filter((s) => s.quantity > 0 && s.quantity <= s.threshold).length ?? 0
  const out = workspace?.stocks.filter((s) => s.quantity === 0).length ?? 0
  const pending = workspace ? pendingRequests(workspace) : 0
  return (
    <div className="bm-home" aria-label="Branch Manager Home Dashboard">
      {workspace ? (
        <BranchOverview workspace={workspace} />
      ) : (
        <>
          <section className="bm-branch-banner" aria-label={branch.name}>
            <div className="bm-banner-photo-wrap">
              <BranchHomeIcon name="shield" size={15} className="bm-banner-shield" />
              <div
                className="bm-branch-photo"
                role="img"
                aria-label="Branch storefront sample image"
              >
                <img
                  src="/branch-assets/moratuwa-branch.png"
                  alt="Branch storefront sample"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none'
                  }}
                />
                <span className="bm-branch-photo-fallback">
                  <span>AUREVIX</span>
                  {branch.name}
                </span>
              </div>
            </div>
            <div className="bm-branch-banner-detail">
              <div className="bm-branch-title">
                <h1>{branch.name}</h1>
                <span className="bm-branch-active">Active</span>
                <span className="bm-branch-sample">DEMO DATA</span>
              </div>
              <div className="bm-branch-id">Branch ID: {branch.code}</div>
              <div className="bm-branch-attributes">
                {branchFields.map(({ label, value, icon }) => (
                  <div className="bm-branch-attribute" key={label}>
                    <span className="bm-attribute-icon">
                      <BranchHomeIcon name={icon} size={25} />
                    </span>
                    <span className="bm-attribute-copy">
                      <strong>{label}</strong>
                      <small>{value}</small>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="bm-kpi-grid" aria-label="Branch stock summary">
            {demoBranch.metrics.map((metric) => (
              <article className={`bm-kpi bm-kpi--${metric.tone}`} key={metric.id}>
                <h2>{metric.label}</h2>
                <span className="bm-kpi-value">{metric.count}</span>
                <BranchHomeIcon name={metric.icon} size={35} className="bm-kpi-icon" />
                <div
                  className={`bm-kpi-change ${metric.direction === 'up' ? 'bm-kpi-up' : 'bm-kpi-down'}`}
                >
                  <strong>{`${metric.direction === 'up' ? '↑' : '↓'} ${metric.change}`}</strong>
                  <small>{metric.note}</small>
                </div>
              </article>
            ))}
          </section>
        </>
      )}

      <div className="bm-home-main-grid">
        <InventoryTrendChart entries={workspace?.entries} />
        <aside className="bm-priority-card" aria-label="Branch priorities">
          <header>
            <h2>Branch priorities</h2>
            <p>
              {branch.name} · {branch.code}
            </p>
          </header>
          <div className="bm-priority-alert">
            <span className="bm-priority-warning">
              <BranchHomeIcon name="warning" size={24} />
            </span>
            <div>
              <strong>STOCK AT RISK</strong>
              <b>
                {workspace ? low : 24} low-stock · {workspace ? out : 6} out-of-stock
              </b>
              <small>Prioritize urgent restocking today</small>
            </div>
          </div>
          <div className="bm-priority-label">
            <span>NEXT ACTIONS</span>
            <span>Review</span>
          </div>
          <div className="bm-priority-actions">
            {quickActions.map((action) => (
              <button
                className="bm-priority-action"
                type="button"
                key={action.id}
                onClick={() => go(action.id)}
              >
                <span className={`bm-priority-action-icon bm-priority-action-icon--${action.tone}`}>
                  <BranchHomeIcon name={action.icon} size={21} />
                </span>
                <span className="bm-priority-action-copy">
                  <strong>{action.title}</strong>
                  <small>
                    {workspace
                      ? ({
                          inventory: `${low} low stock · ${out} out of stock`,
                          requests: `${pending} requests pending`,
                          exceptions: `${workspace.entries.filter((e) => ['Damage', 'Expiry', 'Near expiry'].includes(e.kind) && e.status === 'Pending').length} exceptions pending`,
                        }[action.id] ?? 'Open branch records')
                      : action.description}
                  </small>
                </span>
                <span
                  className={`bm-priority-chevron bm-priority-chevron--${action.tone}`}
                  aria-hidden="true"
                >
                  ›
                </span>
              </button>
            ))}
          </div>
          <button className="bm-open-requests" type="button" onClick={() => go('requests')}>
            Open branch requests <span aria-hidden="true">↗</span>
          </button>
        </aside>
      </div>

      <section className="bm-secondary-metrics" aria-label="Additional stock indicators">
        <article className="bm-secondary-card bm-secondary-card--teal">
          <BranchHomeIcon name="calendar" size={39} />
          <div>
            <h3>Total Products</h3>
            <div className="bm-secondary-value-row">
              <strong>{workspace ? workspace.stocks.length : 18}</strong>
              <div className="bm-secondary-change positive">
                <b>{workspace ? 'Live total' : '↑ 25%'}</b>
                <small>{workspace ? 'tracked branch SKUs' : 'within 7 days'}</small>
              </div>
            </div>
          </div>
        </article>
        <article className="bm-secondary-card bm-secondary-card--olive">
          <BranchHomeIcon name="writeoff" size={39} />
          <div>
            <h3>Pending write-offs</h3>
            <div className="bm-secondary-value-row">
              <strong>
                {workspace
                  ? workspace.entries.filter(
                      (e) => ['Damage', 'Expiry'].includes(e.kind) && e.status === 'Pending',
                    ).length
                  : '07'}
              </strong>
              <div className="bm-secondary-change negative">
                <b>{workspace ? 'Live total' : '↑ 14%'}</b>
                <small>{workspace ? 'awaiting review' : 'waiting approval'}</small>
              </div>
            </div>
          </div>
        </article>
      </section>
      {workspace && (
        <div className="bm-pages">
          <Panel
            title="Recent activity"
            action={
              <button className="bp-secondary" onClick={() => go('history')}>
                View history
              </button>
            }
          >
            {workspace.entries
              .filter((entry) => entry.kind !== 'Message')
              .slice(0, 5)
              .map((entry) => (
                <div className="bm-activity-row" key={entry.id}>
                  <span>
                    <b>{entry.kind}</b>
                    <small>{new Date(entry.createdUtc).toLocaleString()}</small>
                  </span>
                  <Status status={entry.status} />
                </div>
              ))}
            {!workspace.entries.some((entry) => entry.kind !== 'Message') && (
              <p className="bp-empty-inline">No branch activity yet.</p>
            )}
          </Panel>
        </div>
      )}
    </div>
  )
}
