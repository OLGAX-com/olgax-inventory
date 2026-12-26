import { branchDisplayName } from '../components/branchDisplayName'
import type { Workspace } from '../real/branchApi'
import { pendingRequests } from '../real/managerRecords'
import { demoBranch } from '../data/demoBranch'
import { demoPriorities } from '../data/demo/home'
import { BranchHomeIcon } from '../components/BranchHomeIcon'
import { BranchOverview } from '../components/BranchOverview'
import { InventoryTrendChart } from '../components/InventoryTrendChart'
import type { BranchPage } from '../components/branchNavigation'
import { Panel, Status } from '../components/ui/BranchUI'
import { isException, stockStatus } from '../services/branchRules'
import '../styles/home.css'

/** The numbers of the priority card. Demo mode shows the sample branch. */
function branchNumbers(workspace?: Workspace) {
  if (!workspace)
    return {
      low: 24,
      out: 6,
      products: '18',
      writeOffs: '07',
      descriptions: demoPriorities.map((action) => action.description),
    }
  const countStock = (status: string) =>
    workspace.stocks.filter((stock) => stockStatus(stock) === status).length
  const exceptions = workspace.entries.filter(
    (entry) => isException(entry) && entry.status === 'Pending',
  )
  const low = countStock('Low stock')
  const out = countStock('Out of stock')
  return {
    low,
    out,
    products: String(workspace.stocks.length),
    // Near-expiry stock can still be sold, so it is not a write-off.
    writeOffs: String(exceptions.filter((entry) => entry.kind !== 'Near expiry').length),
    descriptions: [
      `${low} low stock · ${out} out of stock`,
      `${pendingRequests(workspace)} requests pending`,
      `${exceptions.length} exceptions pending`,
    ],
  }
}

export function HomePage({
  onNavigate,
  workspace,
}: {
  workspace?: Workspace
  onNavigate: (page: BranchPage) => void
}) {
  const branch = workspace?.member ?? demoBranch
  const numbers = branchNumbers(workspace)
  return (
    <div
      className={workspace ? 'bm-home bm-home--dashboard' : 'bm-home'}
      aria-label="Branch Manager Home Dashboard"
    >
      <BranchOverview workspace={workspace} />
      <div className="bm-home-main-grid">
        <InventoryTrendChart entries={workspace?.entries} />
        <aside className="bm-priority-card" aria-label="Branch priorities">
          <header>
            <h2>Branch priorities</h2>
            <p>
              {branchDisplayName(branch.name)} · {branch.code}
            </p>
          </header>
          <div className="bm-priority-alert">
            <span className="bm-priority-warning">
              <BranchHomeIcon name="warning" size={24} />
            </span>
            <div>
              <strong>STOCK AT RISK</strong>
              <b>
                {numbers.low} low-stock · {numbers.out} out-of-stock
              </b>
              <small>Prioritize urgent restocking today</small>
            </div>
          </div>
          <div className="bm-priority-label">
            <span>NEXT ACTIONS</span>
            <span>Review</span>
          </div>
          <div className="bm-priority-actions">
            {demoPriorities.map((action, index) => (
              <button
                className="bm-priority-action"
                type="button"
                key={action.id}
                onClick={() => onNavigate(action.id)}
              >
                <span className={`bm-priority-action-icon bm-priority-action-icon--${action.tone}`}>
                  <BranchHomeIcon name={action.icon} size={21} />
                </span>
                <span className="bm-priority-action-copy">
                  <strong>{action.title}</strong>
                  <small>{numbers.descriptions[index]}</small>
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
          <button className="bm-open-requests" type="button" onClick={() => onNavigate('requests')}>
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
              <strong>{numbers.products}</strong>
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
              <strong>{numbers.writeOffs}</strong>
              <div className="bm-secondary-change negative">
                <b>{workspace ? 'Live total' : '↑ 14%'}</b>
                <small>{workspace ? 'awaiting review' : 'waiting approval'}</small>
              </div>
            </div>
          </div>
        </article>
      </section>
      {workspace && (
        <RecentActivity workspace={workspace} onOpenHistory={() => onNavigate('history')} />
      )}
    </div>
  )
}

function RecentActivity({
  workspace,
  onOpenHistory,
}: {
  workspace: Workspace
  onOpenHistory: () => void
}) {
  // Messages are private, so they are not part of the activity list.
  const activity = workspace.entries.filter((entry) => entry.kind !== 'Message')
  return (
    <div className="bm-pages">
      <Panel
        title="Recent activity"
        action={
          <button className="bp-secondary" onClick={onOpenHistory}>
            View history
          </button>
        }
      >
        {activity.slice(0, 5).map((entry) => (
          <div className="bm-activity-row" key={entry.id}>
            <span>
              <b>{entry.kind}</b>
              <small>{new Date(entry.createdUtc).toLocaleString()}</small>
            </span>
            <Status status={entry.status} />
          </div>
        ))}
        {!activity.length && <p className="bp-empty-inline">No branch activity yet.</p>}
      </Panel>
    </div>
  )
}
