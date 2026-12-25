import { BranchWorkspace } from '../branch/real/BranchWorkspace'
// STAFF_NOTIFICATION_LOGIN_RESET_V3: reset notifications at every Staff logout.
import { useState } from 'react'
import type { Session } from '../../services/auth'
import { usePersistedTheme } from '../shared'
import { StaffProvider } from './data/staffDemo'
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
  // STAFF_THEME_LOGOUT_FIX_V2: Staff-only theme preference and logout cleanup.
  const staffKey = `aurevix-branch-staff-v1-${session.user.username}-`
  const { theme: staffTheme, changeTheme: changeStaffTheme } = usePersistedTheme(
    staffKey + 'theme',
    theme,
    onThemeChange,
  )
  const handleStaffLogout = () => {
    try {
      window.sessionStorage.removeItem(staffKey + 'notifications')
      window.sessionStorage.removeItem(staffKey + 'notifications-read')
    } catch {
      /* session storage optional */
    }
    try {
      window.localStorage.removeItem(staffKey + 'notifications')
      window.localStorage.removeItem(staffKey + 'notifications-read')
    } catch {
      /* local storage optional */
    }

    onLogout()
  }
  const [page, setPage] = useState<StaffPage>('home')
  const [mobile, setMobile] = useState(false)
  return (
    <StaffProvider username={session.user.username}>
      <div
        className={`portal-chrome portal-chrome--${staffTheme} bs-shell bs-shell--${staffTheme}`}
      >
        <StaffSidebar
          page={page}
          setPage={setPage}
          onLogout={handleStaffLogout}
          mobileOpen={mobile}
          setMobileOpen={setMobile}
        />
        <div className="bs-workspace">
          <StaffHeader
            username={session.user.username}
            theme={staffTheme}
            onThemeChange={changeStaffTheme}
            onLogout={handleStaffLogout}
            onNavigate={setPage}
            mobileOpen={mobile}
            onMenu={() => setMobile(true)}
          />
          <main className="bs-content">
            {page === 'home' ? (
              <Home navigate={setPage} />
            ) : page === 'scan' ? (
              <Scan />
            ) : page === 'requests' ? (
              <Requests />
            ) : page === 'exceptions' ? (
              <Exceptions />
            ) : page === 'profile' ? (
              <Profile username={session.user.username} />
            ) : page === 'settings' ? (
              <Settings
                username={session.user.username}
                theme={staffTheme}
                onThemeChange={changeStaffTheme}
              />
            ) : (
              <Chat />
            )}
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
