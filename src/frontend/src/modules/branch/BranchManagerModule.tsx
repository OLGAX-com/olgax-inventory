import { BranchWorkspace } from '../branch/real/BranchWorkspace'
import { useState } from 'react'
import type { Session } from '../../services/auth'
import { BranchHeader } from './components/BranchHeader'
import { BranchSidebar } from './components/BranchSidebar'
import { branchNavigation, type BranchPage } from './components/branchNavigation'
import { HomePage } from './pages/HomePage'
import { InventoryPage } from './pages/InventoryPage'
import './styles/branch.css'
import { BranchDemoProvider } from './data/portalStore'
import { RequestsPage } from './pages/RequestsPage'
import { HistoryPage } from './pages/HistoryPage'
import { ExceptionsPage } from './pages/ExceptionsPage'
import { ReportsPage } from './pages/ReportsPage'
import { StaffDetailsPage } from './pages/StaffDetailsPage'
import { ProfilePage } from './pages/ProfilePage'
import { SettingsPage } from './pages/SettingsPage'
import { ChatPage } from './pages/ChatPage'
import { BranchPopupHost } from './components/BranchPopup'
import './styles/portal-pages.css'

type Theme = 'light' | 'dark'

function DemoBranchManagerModule({
  session,
  theme,
  onThemeChange,
  onLogout,
}: {
  session: Session
  theme: Theme
  onThemeChange: (theme: Theme) => void
  onLogout: () => void
}) {
  const [page, setPage] = useState<BranchPage>('home')
  const [mobileOpen, setMobileOpen] = useState(false)
  const pageName = branchNavigation.find((item) => item.id === page)?.label ?? 'Home'
  return (
    <BranchDemoProvider>
      <div className={`portal-chrome portal-chrome--${theme} bm-shell bm-shell--${theme}`}>
        <BranchSidebar
          activePage={page}
          onNavigate={setPage}
          onLogout={onLogout}
          mobileOpen={mobileOpen}
          onMobileClose={() => setMobileOpen(false)}
        />
        <div className="bm-workspace">
          <BranchHeader
            username={session.user.username}
            theme={theme}
            onThemeChange={onThemeChange}
            onLogout={onLogout}
            onNavigate={setPage}
            mobileOpen={mobileOpen}
            onMenuClick={() => setMobileOpen(true)}
          />
          <main className="bm-main">
            {page === 'home' ? (
              <HomePage onNavigate={setPage} />
            ) : page === 'inventory' ? (
              <InventoryPage workspace="demo" />
            ) : page === 'requests' ? (
              <RequestsPage />
            ) : page === 'history' ? (
              <HistoryPage />
            ) : page === 'exceptions' ? (
              <ExceptionsPage />
            ) : page === 'reports' ? (
              <ReportsPage />
            ) : page === 'staff' ? (
              <StaffDetailsPage />
            ) : page === 'profile' ? (
              <ProfilePage />
            ) : page === 'settings' ? (
              <SettingsPage theme={theme} onThemeChange={onThemeChange} />
            ) : page === 'chat' ? (
              <ChatPage />
            ) : (
              <section className="bm-placeholder">
                <h1>{pageName}</h1>
              </section>
            )}
          </main>
          <BranchPopupHost />
        </div>
      </div>
    </BranchDemoProvider>
  )
}

export function BranchManagerModule(
  props: Parameters<typeof DemoBranchManagerModule>[0] & {
    onExpired: () => void
    onPasswordChanged?: () => void
  },
) {
  if (props.session.mode === 'real') return <BranchWorkspace {...props} session={props.session} />
  return <DemoBranchManagerModule {...props} />
}
