import { useCallback, useEffect, useMemo, useState } from 'react'
import { DashboardLayout, type DashboardTheme } from '../../layouts/DashboardLayout'
import { SummaryCard } from '../../components/dashboard/DashboardUI'
import type { Session } from '../../services/auth'
import type { AdminDashboardData, AdminDashboardService } from './types'
import { createAdminDashboardService } from './services/adminDashboardService'
import { AdminHeader, AdminSidebar } from './components/AdminChrome'
import { AdminIcon } from './components/AdminIcon'
import { InventoryMovement } from './components/InventoryMovement'
import { LowStockSummary, QuickActions, RecentActivity, TopSellers } from './components/AdminInsights'
import './admin.css'
import { AdminAccessWorkspace } from './AdminAccessWorkspace'
import { createAdminAccessService } from './services/adminAccessService'
import { adminPageHash, parseAdminPage } from './utils/access'
import type { AdminPage } from './accessTypes'
import { AdminProductCatalog } from './AdminProductCatalog'
import { createAdminProductService } from './services/adminProductService'
import { AdminReferences } from './AdminReferences'
import { AdminAccountSettings } from './AdminAccountSettings'
import { createAdminSettingsService } from './services/adminSettingsService'
import { useAdminAppearance } from './hooks/useAdminAppearance'
import type { SettingsDraft } from './settingsTypes'
import { AdminLocations } from './AdminLocations'
import { createAdminLocationService } from './services/adminLocationService'
import { AdminReports } from './AdminReports'
import { createAdminReportService } from './services/adminReportService'
import { emptyReportFilters } from './utils/reports'
import { AdminPrivateChat } from './chat/AdminPrivateChat'
import { createAdminPrivateChatService } from './chat/service'
import type { AdminChatView } from './chat/types'
import { AdminAuditLogs } from './AdminAuditLogs'
import { createAdminAuditService } from './services/adminAuditService'
import { emptyAuditFilters } from './utils/audit'
import type { AuditViewState } from './auditTypes'

type LoadState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: AdminDashboardData }

export function AdminDashboard({ session, theme, onThemeChange, onLogout, onSessionEnded, service }: {
  session: Session
  theme: DashboardTheme
  onThemeChange: (theme: DashboardTheme) => void
  onLogout: () => void
  onSessionEnded?: (expectedSession: Session) => void
  service?: AdminDashboardService
}) {
  const adapter = useMemo(() => service ?? createAdminDashboardService(session.mode), [service, session.mode])
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [page, setPage] = useState(() => parseAdminPage(location.hash))
  const endCurrentSession = useCallback(() => onSessionEnded?.(session), [onSessionEnded, session])
  const accessService = useMemo(() => createAdminAccessService(session), [session])
  const productService = useMemo(() => createAdminProductService(session, endCurrentSession), [session, endCurrentSession])
  const [initialTheme] = useState(theme)
  const settingsService = useMemo(() => createAdminSettingsService(session, initialTheme), [session, initialTheme])
  const [settingsDraft, setSettingsDraft] = useState<SettingsDraft | null>(null)
  const { appearance, chooseAppearance } = useAdminAppearance(theme, onThemeChange)
  const locationService = useMemo(() => createAdminLocationService(session, endCurrentSession), [session, endCurrentSession])
  const reportService = useMemo(() => createAdminReportService(session, locationService), [session, locationService])
  const [reportFilters, setReportFilters] = useState({ ...emptyReportFilters })
  const chatService = useMemo(() => createAdminPrivateChatService(session), [session])
  const [chatView, setChatView] = useState<AdminChatView>({ search: '', selectedId: 'demo-BranchStaff', drafts: {} })
  const auditService = useMemo(() => createAdminAuditService(session), [session])
  const [auditView, setAuditView] = useState<AuditViewState>({ filters: { ...emptyAuditFilters }, page: 1,
    selectedId: session.mode === 'demo' ? 'LOG-002' : null })
  useEffect(() => {
    const change = () => setPage(parseAdminPage(location.hash))
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  useEffect(() => { document.getElementById('admin-dashboard-content')?.focus({ preventScroll: true }) }, [page])
  const navigate = (next: AdminPage) => { location.hash = adminPageHash(next) }
  const logout = () => {
    if (location.hash.startsWith('#/admin/')) history.replaceState(null, '', location.pathname + location.search)
    onLogout()
  }
  const skipToContent = () => {
    const content = document.getElementById('admin-dashboard-content')
    content?.scrollIntoView({ block: 'start' })
    content?.focus({ preventScroll: true })
  }
  useEffect(() => {
    let active = true
    adapter.getDashboard().then(data => { if (active) setState({ status: 'ready', data }) })
      .catch(() => { if (active) setState({ status: 'error' }) })
    return () => { active = false }
  }, [adapter, attempt])

  if (page !== 'dashboard') return <DashboardLayout theme={theme} className={`aurevix-admin av-admin-access av-admin-access--${page}`} contentId="admin-dashboard-content" onSkipToContent={skipToContent}
    sidebar={<AdminSidebar onLogout={logout} activePage={page} onNavigate={navigate} assetTheme={theme} />}
    header={<AdminHeader user={session.user} isDemo={session.mode === 'demo'} theme={theme} onThemeChange={chooseAppearance} onLogout={logout} assetTheme={theme} />}>
    {page === 'chat' ? <AdminPrivateChat service={chatService} view={chatView} onViewChange={setChatView} />
      : page === 'audit-logs' ? <AdminAuditLogs service={auditService} theme={theme} view={auditView} onViewChange={setAuditView}
        onReports={() => navigate('reports')} onSessionRejected={endCurrentSession} />
      : page === 'reports' ? <AdminReports service={reportService} theme={theme} filters={reportFilters} onFiltersChange={setReportFilters} onAudit={() => navigate('audit-logs')} />
      : page === 'settings' ? <AdminAccountSettings service={settingsService} theme={theme} appearance={appearance} onAppearanceChange={chooseAppearance} draft={settingsDraft} onDraftChange={setSettingsDraft} onPasswordChanged={endCurrentSession} onAuthenticationFailure={endCurrentSession} />
      : page === 'branches' ? <AdminLocations service={locationService} theme={theme} />
      : page === 'products' ? <AdminProductCatalog service={productService} theme={theme} onReferences={() => navigate('references')} />
      : page === 'references' ? <AdminReferences service={productService} theme={theme} onCatalog={() => navigate('products')} />
      : <AdminAccessWorkspace page={page} theme={theme} service={accessService} onNavigate={navigate} />}
  </DashboardLayout>

  return <DashboardLayout theme={theme} className="aurevix-admin" contentId="admin-dashboard-content" onSkipToContent={skipToContent}
    sidebar={<AdminSidebar onLogout={logout} onNavigate={navigate} />}
    header={<AdminHeader user={session.user} isDemo={session.mode === 'demo'} theme={theme} onThemeChange={chooseAppearance} onLogout={logout} />}>
    <main className="av-admin-content" id="admin-dashboard-content" tabIndex={-1}>
      <p className="av-admin-eyebrow">ADMINISTRATION / OVERVIEW</p>
      <h1>Admin Dashboard</h1>
      <p className="av-admin-subtitle">Company-wide inventory, purchasing, and stock movement insights</p>
      <div className="av-admin-demo-notice" role="note"><AdminIcon name="overview" /><strong>INVENTORY OVERVIEW</strong><span>{session.mode === 'demo' ? <><b>DEMO MODE</b> · Fictional data. No live inventory, purchases, or stock changes.</> : <><b>REAL MODE</b> · Live Admin data services are not connected.</>}</span></div>
      {state.status === 'loading' && <p className="av-admin-load-state" role="status">Loading Admin Dashboard...</p>}
      {state.status === 'error' && <div className="av-admin-load-state" role="alert"><h2>Admin Dashboard unavailable</h2><p>{session.mode === 'demo' ? 'Could not load fictional dashboard data.' : 'The live Admin Dashboard API is not connected. No demo data is shown.'}</p><button type="button" onClick={() => { setState({ status: 'loading' }); setAttempt(value => value + 1) }}>Retry</button></div>}
      {state.status === 'ready' && <AdminDashboardContent data={state.data} onNavigate={navigate} />}
    </main>
  </DashboardLayout>
}

function AdminDashboardContent({ data, onNavigate }: { data: AdminDashboardData; onNavigate: (page: AdminPage) => void }) {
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
    <QuickActions onNavigate={onNavigate} />
  </>
}
