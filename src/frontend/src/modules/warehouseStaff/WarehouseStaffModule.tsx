import { useCallback, useState } from 'react'
import type { Session } from '../../services/auth'
import { warehouseService } from '../../services/api/warehouseService'
import { WarehouseStaffProvider } from './warehouseStaffDemo'
import type { WarehouseStaffPage } from './warehouseStaffStore'
import { WarehouseStaffSidebar, WarehouseStaffHeader, WarehouseStaffFacilityBanner } from './components/WarehouseStaffChrome'
import { Home } from './pages/Home'
import { Scan } from './pages/Scan'
import { Sop } from './pages/Sop'
import { Kpi } from './pages/Kpi'
import { Exceptions } from './pages/Exceptions'
import { Locations } from './pages/Locations'
import { Profile } from './pages/Profile'
import { Settings } from './pages/Settings'
import { Chat } from './pages/Chat'
import './warehouseStaff.css'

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

  const [staffTheme, setStaffTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = window.localStorage.getItem(storageKey)
      return saved === 'dark' || saved === 'light' ? saved : theme
    } catch {
      return theme
    }
  })

  const applyStaffThemeLocal = useCallback((newTheme: 'light' | 'dark') => {
    setStaffTheme(newTheme)
    try {
      window.localStorage.setItem(storageKey, newTheme)
    } catch {
      /* optional storage */
    }
    onThemeChange(newTheme)
  }, [onThemeChange, storageKey])

  const changeTheme = (newTheme: 'light' | 'dark') => {
    applyStaffThemeLocal(newTheme)
    if (session.mode === 'real' && session.accessToken) {
      void warehouseService.updatePreferences(session.accessToken, { themePreference: newTheme })
    }
  }

  const [currentPage, setCurrentPage] = useState<WarehouseStaffPage>('home')
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const authToken = session.mode === 'real' ? session.accessToken : undefined

  return (
    <WarehouseStaffProvider
      username={session.user.username}
      authToken={authToken}
      onThemeSync={applyStaffThemeLocal}
      onExpired={onExpired}
      onPasswordChanged={onPasswordChanged}
    >
      <div className={`ws-shell ws-shell--${staffTheme}`}>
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
            onThemeChange={changeTheme}
            onLogout={onLogout}
            onNavigate={setCurrentPage}
            onMenu={() => setMobileDrawerOpen(true)}
          />

          <main className="ws-content">
            <WarehouseStaffFacilityBanner />
            {currentPage === 'home' && <Home navigate={setCurrentPage} />}
            {currentPage === 'scan' && <Scan />}
            {currentPage === 'sop' && <Sop onNavigate={setCurrentPage} />}
            {currentPage === 'kpi' && (
              <Kpi
                navigate={setCurrentPage}
                authToken={session.mode === 'real' ? session.accessToken : undefined}
              />
            )}
            {currentPage === 'exceptions' && <Exceptions />}
            {currentPage === 'locations' && <Locations />}
            {currentPage === 'profile' && <Profile />}
            {currentPage === 'settings' && (
              <Settings theme={staffTheme} onThemeChange={changeTheme} />
            )}
            {currentPage === 'chat' && <Chat />}
          </main>
        </div>
      </div>
    </WarehouseStaffProvider>
  )
}
