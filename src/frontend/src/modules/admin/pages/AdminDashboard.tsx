// The style order matters: shared styles first, then admin.css, then the page imports with their own styles.
import '../../shared/styles/shared.css'
import type { SessionEndReason } from '../../../app/useSession'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { DashboardLayout, type DashboardTheme } from '../../../layouts/DashboardLayout'
import type { Session } from '../../../services/auth'
import { SharedPrivateChatPage } from '../../shared/chat/SharedPrivateChatPage'
import { SharedAdminChat } from '../chat/SharedAdminChat'
import { AdminHeader, AdminSidebar } from '../components/AdminChrome'
import { useAdminAppearance } from '../hooks/useAdminAppearance'
import { useAdminData } from '../hooks/useAdminData'
import { useAdminServices } from '../hooks/useAdminServices'
import { createAdminDashboardService } from '../services/adminDashboardService'
import type { AdminPage } from '../types/accessTypes'
import type { AuditViewState } from '../types/auditTypes'
import type { SettingsDraft } from '../types/settingsTypes'
import type { AdminDashboardService } from '../types/types'
import { adminPageHash, parseAdminPage } from '../utils/access'
import { emptyAuditFilters } from '../utils/audit'
import { emptyReportFilters } from '../utils/reports'
import '../../../components/dashboard/dashboard-ui.css'
import '../styles/admin.css'
import { AdminAccessWorkspace } from './AdminAccessWorkspace'
import { AdminAccountSettings } from './AdminAccountSettings'
import { AdminAuditLogs } from './AdminAuditLogs'
import { AdminLocations } from './AdminLocations'
import { AdminOverviewPage } from './AdminOverviewPage'
import { AdminProductCatalog } from './AdminProductCatalog'
import { AdminReferences } from './AdminReferences'
import { AdminReports } from './AdminReports'

const contentId = 'admin-dashboard-content'

/** The Admin entry: sidebar, header and the page of the current address, for example #/admin/users. */
export function AdminDashboard({
  session,
  theme,
  onThemeChange,
  onLogout,
  onSessionEnded,
  service,
}: {
  session: Session
  theme: DashboardTheme
  onThemeChange: (theme: DashboardTheme) => void
  onLogout: () => void
  onSessionEnded?: (expectedSession: Session, reason: SessionEndReason) => void
  service?: AdminDashboardService
}) {
  const endCurrentSession = useCallback(
    () => onSessionEnded?.(session, 'expired'),
    [onSessionEnded, session],
  )
  const dashboardService = useMemo(
    () => service ?? createAdminDashboardService(session, endCurrentSession),
    [service, session, endCurrentSession],
  )
  const dashboard = useAdminData(
    dashboardService.getDashboard,
    'The dashboard could not be loaded. Retry.',
  )
  const services = useAdminServices(session, theme, endCurrentSession)
  const { appearance, chooseAppearance } = useAdminAppearance(
    theme,
    onThemeChange,
    session.mode,
    session.user.id,
  )
  const [page, setPage] = useState(() => parseAdminPage(location.hash))
  const [mobileOpen, setMobileOpen] = useState(false)

  // These values live here so they are kept when the user opens another page and comes back.
  const [settingsDraft, setSettingsDraft] = useState<SettingsDraft | null>(null)
  const [reportFilters, setReportFilters] = useState({ ...emptyReportFilters })
  const [auditView, setAuditView] = useState<AuditViewState>({
    filters: { ...emptyAuditFilters },
    page: 1,
    selectedId: session.mode === 'demo' ? 'LOG-002' : null,
  })

  useEffect(() => {
    const change = () => setPage(parseAdminPage(location.hash))
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  useEffect(() => {
    document.getElementById(contentId)?.focus({ preventScroll: true })
  }, [page])

  const navigate = (next: AdminPage) => {
    setMobileOpen(false)
    location.hash = adminPageHash(next)
  }
  const logout = () => {
    // The next user must not start on an Admin address.
    if (location.hash.startsWith('#/admin/'))
      history.replaceState(null, '', location.pathname + location.search)
    onLogout()
  }
  const skipToContent = () => {
    const content = document.getElementById(contentId)
    content?.scrollIntoView({ block: 'start' })
    content?.focus({ preventScroll: true })
  }

  function currentPage() {
    switch (page) {
      case 'dashboard':
        return (
          <AdminOverviewPage
            state={dashboard.state}
            demo={session.mode === 'demo'}
            onRetry={dashboard.retry}
            onNavigate={navigate}
          />
        )
      case 'chat':
        return session.mode === 'real' ? (
          <SharedPrivateChatPage session={session} search="" onReauthenticate={onLogout} />
        ) : (
          <SharedAdminChat service={services.chat} />
        )
      case 'audit-logs':
        return (
          <AdminAuditLogs
            service={services.audit}
            theme={theme}
            view={auditView}
            onViewChange={setAuditView}
            onReports={() => navigate('reports')}
          />
        )
      case 'reports':
        return (
          <AdminReports
            service={services.reports}
            theme={theme}
            filters={reportFilters}
            onFiltersChange={setReportFilters}
            onAudit={() => navigate('audit-logs')}
          />
        )
      case 'settings':
        return (
          <AdminAccountSettings
            service={services.settings}
            appearance={appearance}
            onAppearanceChange={chooseAppearance}
            draft={settingsDraft}
            onDraftChange={setSettingsDraft}
            onPasswordChanged={() => onSessionEnded?.(session, 'passwordChanged')}
            onAuthenticationFailure={endCurrentSession}
          />
        )
      case 'branches':
        return <AdminLocations service={services.locations} theme={theme} />
      case 'products':
        return (
          <AdminProductCatalog
            service={services.products}
            theme={theme}
            onReferences={() => navigate('references')}
          />
        )
      case 'references':
        return (
          <AdminReferences
            service={services.products}
            theme={theme}
            onCatalog={() => navigate('products')}
          />
        )
      default:
        return (
          <AdminAccessWorkspace
            page={page}
            theme={theme}
            service={services.access}
            onNavigate={navigate}
          />
        )
    }
  }

  return (
    <DashboardLayout
      sharedChrome
      theme={theme}
      className={
        page === 'dashboard'
          ? 'aurevix-admin'
          : `aurevix-admin av-admin-access av-admin-access--${page}`
      }
      contentId={contentId}
      onSkipToContent={skipToContent}
      sidebar={
        <AdminSidebar
          onLogout={logout}
          mobileOpen={mobileOpen}
          onMobileClose={() => setMobileOpen(false)}
          activePage={page}
          onNavigate={navigate}
        />
      }
      header={
        <AdminHeader
          dashboard={dashboard.data ?? undefined}
          dashboardError={dashboard.state.status === 'error'}
          user={session.user}
          isDemo={session.mode === 'demo'}
          theme={theme}
          onThemeChange={chooseAppearance}
          onLogout={logout}
          onNavigate={navigate}
          mobileOpen={mobileOpen}
          onMenuClick={() => setMobileOpen((value) => !value)}
        />
      }
    >
      {currentPage()}
    </DashboardLayout>
  )
}
