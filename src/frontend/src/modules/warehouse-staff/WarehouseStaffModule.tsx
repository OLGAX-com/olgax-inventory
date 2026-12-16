import { useState } from 'react'
import type { Session } from '../../services/auth'
import { usePersistedTheme } from '../shared'
import { WarehouseStaffProvider } from './data/warehouseStaffDemo'
import { useWarehouseStaff, type WarehouseStaffPage } from './data/warehouseStaffStore'
import { WarehouseStaffRealProvider } from './data/WarehouseStaffRealProvider'
import { ChatPage as WarehouseChat } from '../warehouse/pages/ChatPage'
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

type Props = {
  session: Session
  theme: 'light' | 'dark'
  onThemeChange: (v: 'light' | 'dark') => void
  onLogout: () => void
  onExpired?: () => void
  onPasswordChanged?: () => void
}

type ShellProps = Props & {
  currentPage: WarehouseStaffPage
  setCurrentPage: (page: WarehouseStaffPage) => void
}

export function WarehouseStaffModule(props: Props) {
  const [currentPage, setCurrentPage] = useState<WarehouseStaffPage>('home')
  const shell = { ...props, currentPage, setCurrentPage }
  const { session, onThemeChange, onExpired, onLogout, onPasswordChanged } = props
  if (!session.user.roles.includes('WarehouseStaff') ||
    (session.mode === 'real' && (!session.accessToken.trim() || session.setupStep))) {
    return <p role="alert">Sign in with a fully set up warehouse staff account.</p>
  }
  return session.mode === 'real'
    ? <WarehouseStaffRealProvider key={session.expiresAtUtc} session={session} onThemeSync={onThemeChange}
        onExpired={onExpired} onLogout={onLogout} onPasswordChanged={onPasswordChanged}>
        <StaffShell {...shell} />
      </WarehouseStaffRealProvider>
    : <DemoShell {...shell} />
}

function DemoShell(props: ShellProps) {
  const username = props.session.user.username
  const { theme, changeTheme } = usePersistedTheme('aurevix-warehouse-staff-v1-' + username + '-theme', props.theme, props.onThemeChange)
  return <WarehouseStaffProvider username={username}>
    <StaffShell {...props} theme={theme} onThemeChange={changeTheme} />
  </WarehouseStaffProvider>
}

function StaffShell({ session, theme: staffTheme, onThemeChange: changeTheme, onLogout, onExpired, currentPage, setCurrentPage }: ShellProps) {
  const { isRealMode, updatePreferences } = useWarehouseStaff()
  function changeThemeFromHeader(themePreference: 'light' | 'dark') {
    if (isRealMode) void updatePreferences({ themePreference }).catch(() => {}) // Provider displays the failure.
    else changeTheme(themePreference)
  }
  const [lookup, setLookup] = useState({ sku: '', sequence: 0 })
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)

  function navigate(page: WarehouseStaffPage) {
    setLookup({ sku: '', sequence: 0 })
    setCurrentPage(page)
  }

  return (
    <div className={`ws-shell ws-shell--${staffTheme}`}>
      <WarehouseStaffSidebar
        page={currentPage}
        setPage={navigate}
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
          onProduct={sku => {
            setLookup(prev => ({ sku, sequence: prev.sequence + 1 }))
            setCurrentPage('scan')
          }}
          onNavigate={navigate}
          onMenu={() => setMobileDrawerOpen(true)}
        />

        <main className="ws-content">
          {!isRealMode && <div className="ws-demo-label">Demo mode · Simulated warehouse activity</div>}
          <WarehouseStaffFacilityBanner />
          {currentPage === 'home' && <Home navigate={navigate} />}
          {currentPage === 'scan' && <Scan key={lookup.sequence} initialSku={lookup.sku} />}
          {currentPage === 'sop' && <Sop onNavigate={navigate} />}
          {currentPage === 'kpi' && <Kpi navigate={navigate} authToken={session.mode === 'real' ? session.accessToken : undefined} onExpired={onExpired} />}
          {currentPage === 'exceptions' && <Exceptions />}
          {currentPage === 'locations' && <Locations />}
          {currentPage === 'profile' && <Profile />}
          {currentPage === 'settings' && <Settings theme={staffTheme} onThemeChange={changeTheme} />}
          {currentPage === 'chat' && (session.mode === 'real'
            ? <WarehouseChat session={session} onExpired={onExpired} /> : <Chat />)}
        </main>
      </div>
    </div>
  )
}
