import { useEffect, useMemo, useState } from 'react'
import { DashboardLayout, type DashboardTheme } from '../../layouts/DashboardLayout'
import { SummaryCard } from '../../components/dashboard/DashboardUI'
import type { DemoSession } from '../../services/auth'
import type { AdminDashboardData, AdminDashboardService } from './types'
import { createAdminDashboardService } from './services/adminDashboardService'
import { AdminHeader, AdminSidebar } from './components/AdminChrome'
import { AdminIcon } from './components/AdminIcon'
import { InventoryMovement } from './components/InventoryMovement'
import { LowStockSummary, QuickActions, RecentActivity, TopSellers } from './components/AdminInsights'
import './admin.css'

type LoadState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: AdminDashboardData }

export function AdminDashboard({ session, theme, onThemeChange, onLogout, service }: {
  session: DemoSession
  theme: DashboardTheme
  onThemeChange: (theme: DashboardTheme) => void
  onLogout: () => void
  service?: AdminDashboardService
}) {
  const adapter = useMemo(() => service ?? createAdminDashboardService(session.mode), [service, session.mode])
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    adapter.getDashboard().then(data => { if (active) setState({ status: 'ready', data }) })
      .catch(() => { if (active) setState({ status: 'error' }) })
    return () => { active = false }
  }, [adapter, attempt])

  return <DashboardLayout theme={theme} className="aurevix-admin" contentId="admin-dashboard-content"
    sidebar={<AdminSidebar onLogout={onLogout} />}
    header={<AdminHeader user={session.user} theme={theme} onThemeChange={onThemeChange} onLogout={onLogout} />}>
    <main className="av-admin-content" id="admin-dashboard-content" tabIndex={-1}>
      <p className="av-admin-eyebrow">ADMINISTRATION / OVERVIEW</p>
      <h1>Admin Dashboard</h1>
      <p className="av-admin-subtitle">Company-wide inventory, purchasing, and stock movement insights</p>
      <div className="av-admin-demo-notice" role="note"><AdminIcon name="overview" /><strong>INVENTORY OVERVIEW</strong><span><b>DEMO MODE</b> · Fictional data. No live inventory, purchases, or stock changes.</span></div>
      {state.status === 'loading' && <p className="av-admin-load-state" role="status">Loading Admin Dashboard...</p>}
      {state.status === 'error' && <div className="av-admin-load-state" role="alert"><h2>Admin Dashboard unavailable</h2><p>Could not load fictional dashboard data.</p><button type="button" onClick={() => { setState({ status: 'loading' }); setAttempt(value => value + 1) }}>Retry</button></div>}
      {state.status === 'ready' && <AdminDashboardContent data={state.data} />}
    </main>
  </DashboardLayout>
}

function AdminDashboardContent({ data }: { data: AdminDashboardData }) {
  const lowStockTotal = data.lowStock.reduce((total, item) => total + item.items, 0)
  return <>
    <section className="av-admin-kpis" aria-label="Fictional company summary">
      <SummaryCard label="TOTAL PRODUCTS" value={data.totalProducts} note="Catalog records" icon={<AdminIcon name="totalProducts" />} />
      <SummaryCard label="LOW-STOCK ITEMS" value={lowStockTotal} note="Across stock locations" tone="warning" icon={<AdminIcon name="lowStock" />} />
      <SummaryCard label="PENDING POs" value={data.pendingOrders} note="Review states pending" tone="teal" icon={<AdminIcon name="pendingOrders" />} />
      <SummaryCard label="TODAY'S MOVEMENTS" value={data.todayMovements} note="Example movements" icon={<AdminIcon name="movements" />} />
      <SummaryCard label="Active Branches" value={data.activeBranches} note="Active branches" tone="teal" icon={<AdminIcon name="activeBranches" />} />
    </section>
    <div className="av-admin-analytics-heading"><p>INVENTORY ANALYTICS</p><h2>Overview of movement and availability</h2></div>
    <div className="av-admin-analytics-grid"><InventoryMovement data={data} /><LowStockSummary data={data} /></div>
    <div className="av-admin-detail-grid"><TopSellers data={data} /><RecentActivity data={data} /></div>
    <QuickActions />
  </>
}
