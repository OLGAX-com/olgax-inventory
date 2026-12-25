import { SummaryCard } from '../../../components/dashboard/DashboardUI'
import {
  LowStockSummary,
  QuickActions,
  RecentActivity,
  TopSellers,
} from '../components/AdminInsights'
import { AdminIcon } from '../components/AdminIcon'
import { LoadingMessage, LoadProblem } from '../components/AdminPageParts'
import { InventoryMovement } from '../components/InventoryMovement'
import type { LoadState } from '../hooks/useAdminData'
import type { AdminPage } from '../types/accessTypes'
import type { AdminDashboardData, AdminDashboardMetric } from '../types/types'

const metricValue = (metric: AdminDashboardMetric) =>
  metric.available && metric.value !== null ? metric.value : 'Unavailable'

export function AdminOverviewPage({
  state,
  demo,
  onRetry,
  onNavigate,
}: {
  state: LoadState<AdminDashboardData>
  demo: boolean
  onRetry: () => void
  onNavigate: (page: AdminPage) => void
}) {
  return (
    <main className="av-admin-content" id="admin-dashboard-content" tabIndex={-1}>
      <p className="av-admin-eyebrow">ADMINISTRATION / OVERVIEW</p>
      <h1>Admin Dashboard</h1>
      <p className="av-admin-subtitle">
        Company-wide inventory, purchasing, and stock movement insights
      </p>
      <div className="av-admin-demo-notice" role="note">
        <AdminIcon name="overview" />
        <strong>INVENTORY OVERVIEW</strong>
        <span>
          {demo ? (
            <>
              <b>DEMO MODE</b> · Fictional data. No live inventory, purchases, or stock changes.
            </>
          ) : (
            <>
              <b>REAL MODE</b> · Live database-backed summary. Unsupported metrics are marked
              unavailable.
            </>
          )}
        </span>
      </div>
      {state.status === 'loading' && <LoadingMessage>Loading Admin Dashboard...</LoadingMessage>}
      {state.status === 'error' && (
        <LoadProblem
          title="Admin Dashboard unavailable"
          message={state.message}
          onRetry={onRetry}
        />
      )}
      {state.status === 'ready' && <Overview data={state.data} onNavigate={onNavigate} />}
    </main>
  )
}

function Overview({
  data,
  onNavigate,
}: {
  data: AdminDashboardData
  onNavigate: (page: AdminPage) => void
}) {
  const cards = [
    { label: 'TOTAL PRODUCTS', metric: data.totalProducts, icon: 'totalProducts' },
    { label: 'LOW-STOCK ITEMS', metric: data.lowStockItems, icon: 'lowStock', tone: 'warning' },
    { label: 'PENDING POs', metric: data.pendingOrders, icon: 'pendingOrders', tone: 'teal' },
    { label: "TODAY'S MOVEMENTS", metric: data.todayMovements, icon: 'movements' },
    { label: 'Active Branches', metric: data.activeBranches, icon: 'activeBranches', tone: 'teal' },
  ] as const
  return (
    <>
      <section className="av-admin-kpis" aria-label="Admin company summary">
        {cards.map((card) => (
          <SummaryCard
            key={card.label}
            label={card.label}
            value={metricValue(card.metric)}
            note={card.metric.note}
            tone={'tone' in card ? card.tone : undefined}
            icon={<AdminIcon name={card.icon} />}
          />
        ))}
      </section>
      <div className="av-admin-analytics-heading">
        <p>INVENTORY ANALYTICS</p>
        <h2>Overview of movement and availability</h2>
      </div>
      <div className="av-admin-analytics-grid">
        <InventoryMovement data={data} />
        <LowStockSummary data={data} />
      </div>
      <div className="av-admin-detail-grid">
        <TopSellers data={data} />
        <RecentActivity data={data} />
      </div>
      <QuickActions onNavigate={onNavigate} />
    </>
  )
}
