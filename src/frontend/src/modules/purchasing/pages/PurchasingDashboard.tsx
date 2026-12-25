import { useEffect, useMemo, useState } from 'react'
import type { Session } from '../../../services/auth'
import { PurchasingLayout } from '../components/PurchasingLayout'
import { OrderFilters } from '../components/OrderFilters'
import { PurchaseOrderList } from '../components/PurchaseOrderList'
import { PurchasingWorkQueue } from '../components/PurchasingWorkQueue'
import { createPurchasingService } from '../services/purchasingService'
import {
  emptyFilters,
  filterOrders,
  getDashboardCounts,
  getWeeklyOrderCounts,
} from '../utils/dashboard'
import type {
  DashboardData,
  OrderFilters as Filters,
  PurchasingService,
  Theme,
} from '../types/types'
import type { PurchasingRoute } from '../types/domain'
import '../styles/purchasing.css'

type LoadState = (
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: DashboardData }
) & { mode: Session['mode'] }
export function PurchasingDashboard({
  session,
  theme,
  onThemeChange,
  onLogout,
  service,
}: {
  session: Session
  theme: Theme
  onThemeChange: (theme: Theme) => void
  onLogout: () => void
  service?: PurchasingService
}) {
  const dataService = useMemo(
    () => service ?? createPurchasingService(session.mode),
    [service, session.mode],
  )
  const [state, setState] = useState<LoadState>({ status: 'loading', mode: session.mode })
  const [attempt, setAttempt] = useState(0)
  const [filters, setFilters] = useState<Filters>(emptyFilters)
  useEffect(() => {
    let active = true
    dataService
      .getDashboard()
      .then((data) => {
        if (active) setState({ status: 'ready', data, mode: session.mode })
      })
      .catch(() => {
        if (active)
          setState({
            status: 'error',
            mode: session.mode,
            message:
              session.mode === 'real'
                ? 'Purchasing API is not connected. No demo data is used in REAL mode.'
                : 'Could not load the demo purchasing dashboard. Please retry.',
          })
      })
    return () => {
      active = false
    }
  }, [dataService, attempt, session.mode])
  // Never display a previous demo result while a new REAL service is loading.
  const view = state.mode === session.mode ? state : { status: 'loading' as const }
  const changeFilters = (value: Filters) => setFilters(value)
  return (
    <PurchasingLayout
      user={session.user}
      theme={theme}
      onThemeChange={onThemeChange}
      onLogout={onLogout}
      search={filters.search}
      onSearch={(search) => changeFilters({ ...filters, search })}
    >
      <main className="p01-content">
        <p className="p01-eyebrow">PURCHASING / Dashboard</p>
        <h1>Purchase Order Dashboard</h1>
        <p className="p01-subtitle">
          <span className="p01-desktop-copy">
            Monitor draft, outstanding, and received purchase orders
          </span>
          <span className="p01-mobile-copy">Track current purchase orders</span>
        </p>
        <div className="p01-demo-notice">
          <strong>{session.mode === 'demo' ? 'DEMO MODE' : 'REAL MODE'}</strong> -{' '}
          {session.mode === 'demo'
            ? 'Fictional records. Read-only preview; no real approvals, purchases, or stock updates.'
            : 'Purchasing requires a connected API; mock data is never substituted.'}
        </div>
        {view.status === 'loading' && (
          <div className="p01-panel p01-load-state" role="status">
            Loading purchase orders...
          </div>
        )}
        {view.status === 'error' && (
          <div className="p01-panel p01-load-state" role="alert">
            <h2>Purchasing dashboard unavailable</h2>
            <p>{view.message}</p>
            <button
              onClick={() => {
                setState({ status: 'loading', mode: session.mode })
                setAttempt((value) => value + 1)
              }}
            >
              Retry
            </button>
          </div>
        )}
        {view.status === 'ready' && (
          <DashboardContent
            data={view.data}
            filters={filters}
            onFiltersChange={changeFilters}
            theme={theme}
          />
        )}
      </main>
    </PurchasingLayout>
  )
}
export function DashboardContent({
  data,
  filters,
  onFiltersChange,
  theme,
  navigate,
}: {
  data: DashboardData
  filters: Filters
  onFiltersChange: (filters: Filters) => void
  theme: Theme
  navigate?: (route: PurchasingRoute) => void
}) {
  const orders = filterOrders(data, filters)
  const counts = getDashboardCounts(data)
  const weeks = getWeeklyOrderCounts(data)
  const maxCount = Math.max(1, ...weeks.map((week) => week.count))
  const months = [...new Set(data.orders.map((order) => order.createdOn.slice(0, 7)))]
    .sort()
    .reverse()
  return (
    <>
      <section className="p01-metrics" aria-label="All demo order totals">
        {[
          ['Open purchase orders', 'Open POs', counts.outstanding, 'Example outstanding orders'],
          ['Awaiting action', 'Awaiting', counts.awaitingReview, 'Requires authorized review'],
          ['Partially received', 'Partial POs', counts.partial, 'Warehouse receipts pending'],
        ].map(([label, mobileLabel, count, note]) => (
          <article key={label} className="p01-metric">
            <h2>
              <span className="p01-desktop-copy">{label}</span>
              <span className="p01-mobile-copy">{mobileLabel}</span>
            </h2>
            <strong data-metric={label}>{String(count).padStart(2, '0')}</strong>
            <p>{note}</p>
          </article>
        ))}
      </section>
      <div className="p01-filters">
        <OrderFilters
          filters={filters}
          suppliers={data.suppliers}
          months={months}
          onChange={onFiltersChange}
          prefix="desktop"
        />
      </div>
      <div className="p01-columns">
        <section className="p01-panel p01-orders" id="p01-orders" aria-label="Purchase orders">
          <h2>
            <span className="p01-desktop-copy">Purchase orders</span>
            <span className="p01-mobile-copy">Purchasing overview</span>
          </h2>
          <p className="p01-muted p01-desktop-copy">Recent order activity and current statuses.</p>
          <details className="p01-mobile-filters">
            <summary>Filter orders</summary>
            <OrderFilters
              filters={filters}
              suppliers={data.suppliers}
              months={months}
              onChange={onFiltersChange}
              prefix="mobile"
            />
          </details>
          <figure className="p01-overview-chart">
            <figcaption>Orders by week (older records grouped as Earlier)</figcaption>
            <div className="p01-bars">
              {weeks.map((week) => (
                <div key={week.label}>
                  <span
                    className="p01-bar"
                    style={{ height: `${(week.count / maxCount) * 100}%` }}
                    title={`${week.label}: ${week.count} orders`}
                  />
                  <span className="p01-sr-only">
                    Week {week.label}: {week.count} orders.
                  </span>
                  <small aria-hidden="true">{week.label}</small>
                </div>
              ))}
            </div>
          </figure>
          <PurchaseOrderList
            key={JSON.stringify(filters)}
            orders={orders}
            data={data}
            theme={theme}
            onOpen={navigate ? (orderId) => navigate({ screen: 'P05', orderId }) : undefined}
          />
          {Object.values(filters).some(Boolean) && (
            <button className="p01-clear" onClick={() => onFiltersChange(emptyFilters)}>
              Clear filters
            </button>
          )}
          <aside className="p01-responsibility">
            <h3>Purchasing responsibility</h3>
            <p>
              Purchasing issues approved orders and reviews supplier responses. Warehouse staff
              record received stock. Approval and closure actions depend on assigned permissions.
            </p>
          </aside>
        </section>
        <PurchasingWorkQueue data={data} navigate={navigate} />
      </div>
      <section className="p01-panel p01-workflow-notes">
        <h2>Workflow notes</h2>
        <p>Draft - Approved - Ordered</p>
        <p>Partially Received - Received - Closed</p>
        <p>Transitions require agreed rules and backend authorization.</p>
      </section>
      <section className="p01-panel p01-action-bar">
        <div>
          <h2>
            <span className="p01-desktop-copy">Purchase order monitoring</span>
            <span className="p01-mobile-copy">Next actions</span>
          </h2>
          <p>Review alerts, compare suppliers, and prepare a local demo draft.</p>
        </div>
        <div className="p01-action-buttons">
          <button disabled={!navigate} onClick={() => navigate?.({ screen: 'P02' })}>
            View low-stock alerts
          </button>
          <button
            className="p01-primary"
            disabled={!navigate}
            onClick={() => navigate?.({ screen: 'P04' })}
          >
            <span className="p01-desktop-copy">Create new PO</span>
            <span className="p01-mobile-copy">Create PO</span>
          </button>
          <button
            className="p01-mobile-copy"
            onClick={() =>
              document.getElementById('p01-orders')?.scrollIntoView({ behavior: 'smooth' })
            }
          >
            Review orders
          </button>
        </div>
      </section>
    </>
  )
}
