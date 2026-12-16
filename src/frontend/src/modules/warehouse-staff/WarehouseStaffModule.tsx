import { useCallback, useState } from 'react'
import type { Session } from '../../services/auth'
import { usePersistedTheme } from '../shared'
import { WarehouseStaffProvider } from './data/warehouseStaffDemo'
import { useWarehouseStaff, type WarehouseStaffPage } from './data/warehouseStaffStore'
import { warehouseService } from '../../services/api/warehouseService'
import { WarehouseStaffSidebar, WarehouseStaffHeader, WarehouseStaffFacilityBanner } from './components/WarehouseStaffChrome'
import { Home } from './pages/Home'
import { Scan } from './pages/Scan'
import { Sop } from './pages/Sop'
import { Kpi } from './pages/Kpi'
import { Exceptions } from './pages/Exceptions'
import { Locations } from './pages/Locations'
import { Profile } from './pages/Profile'
import { Settings } from './pages/Settings'
import { SharedPrivateChatPage } from '../purchasing/chat/SharedPrivateChatPage'
import { Chat } from './pages/Chat'
import './styles/warehouseStaff.css'

export function WarehouseStaffModule({
  session,
  theme,
  onThemeChange,
  onLogout,
  onExpired,
  onPasswordChanged,
}: {
  session: Session
  theme: 'light' | 'dark'
  onThemeChange: (v: 'light' | 'dark') => void
  onLogout: () => void
  onExpired?: () => void
  onPasswordChanged?: () => void
}) {
  const storageKey = `aurevix-warehouse-staff-v1-${session.user.username}-theme`

  const { theme: staffTheme, changeTheme } = usePersistedTheme(
    storageKey,
    theme,
    onThemeChange,
  )

  const [preferenceError, setPreferenceError] = useState('')
  const changeThemeFromHeader = useCallback((newTheme: 'light' | 'dark') => {
    changeTheme(newTheme)
    if (session.mode === 'real' && session.accessToken) {
      void warehouseService.updatePreferences(session.accessToken, { themePreference: newTheme }).then(() => {
        setPreferenceError('')
      }).catch(() => {
        setPreferenceError('Theme changed for this session, but could not be saved to your account.')
      })
    }
  }, [changeTheme, session])

  const [currentPage, setCurrentPage] = useState<WarehouseStaffPage>('home')
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const authToken = session.mode === 'real' ? session.accessToken : undefined

  return (
    <WarehouseStaffProvider
      username={session.user.username}
      authToken={authToken}
      onThemeSync={changeTheme}
      onExpired={onExpired}
      onPasswordChanged={onPasswordChanged}
    >
      <div className={`portal-chrome portal-chrome--${staffTheme} ws-shell ws-shell--${staffTheme}`}>
        <WarehouseStaffSidebar
          page={currentPage}
          setPage={setCurrentPage}
          onLogout={onLogout}
          mobileOpen={mobileDrawerOpen}
          setMobileOpen={setMobileDrawerOpen}
        />

        <div className="ws-workspace">
          <WarehouseStaffHeader
            username={session.user.username}
            theme={staffTheme}
            onThemeChange={changeThemeFromHeader}
            onLogout={onLogout}
            onNavigate={setCurrentPage}
            onMenu={() => setMobileDrawerOpen(value => !value)}
            mobileOpen={mobileDrawerOpen}
          />

          <main className="ws-content">
            {currentPage !== 'chat' && preferenceError && <p className="ws-priority-banner" role="alert">{preferenceError}</p>}
            {currentPage === 'chat' && session.mode === 'real'
              ? <SharedPrivateChatPage session={session} search="" onReauthenticate={onLogout} />
              : <WarehouseStaffMainContent
              currentPage={currentPage}
              setCurrentPage={setCurrentPage}
              staffTheme={staffTheme}
              changeTheme={changeTheme}
              realToken={session.mode === 'real' ? session.accessToken : undefined}
            />}
          </main>
        </div>
      </div>
    </WarehouseStaffProvider>
  )
}

function WarehouseStaffMainContent({
  currentPage,
  setCurrentPage,
  staffTheme,
  changeTheme,
  realToken,
}: {
  currentPage: WarehouseStaffPage
  setCurrentPage: (p: WarehouseStaffPage) => void
  staffTheme: 'light' | 'dark'
  changeTheme: (v: 'light' | 'dark') => void
  realToken?: string
}) {
  const { isRealMode, syncLoading, realSummary, syncError, refreshStaffWarehouse } = useWarehouseStaff()

  if (isRealMode && syncLoading && !realSummary) {
    return (
      <section className="ws-panel" style={{ marginTop: '12px' }} role="status">
        <div className="ws-panel-head">
          <div>
            <h2>Loading Central Warehouse Workspace…</h2>
            <p>Syncing live stock, shift tasks, and SOP compliance records from PostgreSQL.</p>
          </div>
        </div>
      </section>
    )
  }

  return (
    <>
      {isRealMode && syncError && (
        <div className="ws-priority-banner" style={{ marginBottom: '12px', borderColor: '#ef4444' }} role="alert">
          <div>
            <strong>Unable to refresh live workspace</strong>
            <span style={{ display: 'block', fontSize: '13px' }}>{syncError}</span>
          </div>
          <button type="button" className="ws-btn-primary" onClick={() => { void refreshStaffWarehouse() }}>
            Retry
          </button>
        </div>
      )}
      <WarehouseStaffFacilityBanner />
      {currentPage === 'home' && <Home navigate={setCurrentPage} />}
      {currentPage === 'scan' && <Scan />}
      {currentPage === 'sop' && <Sop onNavigate={setCurrentPage} />}
      {currentPage === 'kpi' && <Kpi navigate={setCurrentPage} authToken={realToken} />}
      {currentPage === 'exceptions' && <Exceptions />}
      {currentPage === 'locations' && <Locations />}
      {currentPage === 'profile' && <Profile />}
      {currentPage === 'settings' && <Settings theme={staffTheme} onThemeChange={changeTheme} />}
      {currentPage === 'chat' && <Chat />}
    </>
  )
}
