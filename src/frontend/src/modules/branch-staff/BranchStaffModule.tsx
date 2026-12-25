import { BranchWorkspace } from '../branch/real/BranchWorkspace'
import { useState } from 'react'
import type { Session } from '../../services/auth'
import { usePersistedTheme } from '../shared'
import { StaffProvider } from './data/staffDemo'
import { clearStaffNotifications, staffStorageKey } from './data/staffStorage'
import type { StaffPage } from './types/staffTypes'
import { StaffSidebar, StaffHeader } from './components/StaffChrome'
import { Home } from './pages/Home'
import { Scan } from './pages/Scan'
import { Requests } from './pages/Requests'
import { Exceptions } from './pages/Exceptions'
import { Profile } from './pages/Profile'
import { Settings } from './pages/Settings'
import { Chat } from './pages/Chat'
import './styles/staff.css'

function DemoBranchStaffModule({
  session,
  theme,
  onThemeChange,
  onLogout,
}: {
  session: Session
  theme: 'light' | 'dark'
  onThemeChange: (v: 'light' | 'dark') => void
  onLogout: () => void
}) {
  const { username } = session.user
  const { theme: staffTheme, changeTheme: changeStaffTheme } = usePersistedTheme(
    staffStorageKey(username, 'theme'),
    theme,
    onThemeChange,
  )
  const signOut = () => {
    clearStaffNotifications(username)
    onLogout()
  }
  const [page, setPage] = useState<StaffPage>('home')
  const [mobile, setMobile] = useState(false)
  return (
    <StaffProvider username={username}>
      <div
        className={`portal-chrome portal-chrome--${staffTheme} bs-shell bs-shell--${staffTheme}`}
      >
        <StaffSidebar
          page={page}
          setPage={setPage}
          onLogout={signOut}
          mobileOpen={mobile}
          setMobileOpen={setMobile}
        />
        <div className="bs-workspace">
          <StaffHeader
            username={username}
            theme={staffTheme}
            onThemeChange={changeStaffTheme}
            onLogout={signOut}
            onNavigate={setPage}
            mobileOpen={mobile}
            onMenu={() => setMobile(true)}
          />
          <main className="bs-content">
            {page === 'home' && <Home navigate={setPage} />}
            {page === 'scan' && <Scan />}
            {page === 'requests' && <Requests />}
            {page === 'exceptions' && <Exceptions />}
            {page === 'profile' && <Profile username={username} />}
            {page === 'settings' && (
              <Settings username={username} theme={staffTheme} onThemeChange={changeStaffTheme} />
            )}
            {page === 'chat' && <Chat />}
          </main>
        </div>
      </div>
    </StaffProvider>
  )
}

export function BranchStaffModule(
  props: Parameters<typeof DemoBranchStaffModule>[0] & {
    onExpired: () => void
    onPasswordChanged?: () => void
  },
) {
  if (props.session.mode === 'real') return <BranchWorkspace {...props} session={props.session} />
  return <DemoBranchStaffModule {...props} />
}
