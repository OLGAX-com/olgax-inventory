import type { ReactNode } from 'react'
import { type BranchIconName } from '../../branch/components/BranchIcon'
import { SharedSidebar } from '../../shared/navigation/SharedSidebar'
import { SharedTopbar } from '../../shared/navigation/SharedTopbar'
import { usePortalPageSearch } from '../../shared/navigation/usePortalPageSearch'
import { useStaff } from '../data/staffStore'
import type { StaffPage } from '../types/staffTypes'
import { StaffNotifications } from './StaffNotifications'

const menu: { id: StaffPage; label: string; icon: BranchIconName }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'scan', label: 'Scan', icon: 'inventory' },
  { id: 'requests', label: 'Requests', icon: 'requests' },
  { id: 'exceptions', label: 'Exceptions', icon: 'exceptions' },
  { id: 'profile', label: 'Profile', icon: 'profile' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
  { id: 'chat', label: 'Chat', icon: 'chat' },
]
export function StaffSidebar({
  page,
  setPage,
  onLogout,
  mobileOpen,
  setMobileOpen,
}: {
  page: StaffPage
  setPage: (p: StaffPage) => void
  onLogout: () => void
  mobileOpen: boolean
  setMobileOpen: (v: boolean) => void
}) {
  return (
    <SharedSidebar
      role="Branch Staff"
      items={menu}
      activePage={page}
      onNavigate={setPage}
      onLogout={onLogout}
      mobileOpen={mobileOpen}
      onMobileClose={() => setMobileOpen(false)}
      navClassName="bs-nav"
      logoutClassName="bs-logout"
    />
  )
}
type HeaderProps = {
  username: string
  theme: 'light' | 'dark'
  onThemeChange: (v: 'light' | 'dark') => void
  onLogout: () => void
  onNavigate: (p: StaffPage) => void
  onMenu: () => void
  mobileOpen?: boolean
}
export function StaffHeader(props: HeaderProps) {
  const { profile } = useStaff()
  return <StaffHeaderView {...props} profile={profile} />
}
export function StaffHeaderView({
  username,
  theme,
  onThemeChange,
  onLogout,
  onNavigate,
  onMenu,
  mobileOpen,
  profile,
  branchName,
  notifications,
}: HeaderProps & {
  profile: { photo: string; displayName: string }
  branchName?: string
  notifications?: ReactNode
}) {
  const search = usePortalPageSearch(menu, onNavigate, 'Search branch pages')
  return (
    <SharedTopbar
      title={branchName ?? 'Moratuwa Branch'}
      subtitle="Multi-branch inventory management"
      role="Branch Staff"
      username={username}
      displayName={profile.displayName}
      avatarUrl={profile.photo}
      theme={theme}
      onThemeChange={onThemeChange}
      onLogout={onLogout}
      onMenuClick={onMenu}
      mobileOpen={mobileOpen}
      search={search}
      notifications={({ closeAccount }) =>
        notifications ?? (
          <StaffNotifications
            key={username}
            username={username}
            onOpen={closeAccount}
            onChat={() => onNavigate('chat')}
          />
        )
      }
      accountActions={[
        { label: 'View Profile', onClick: () => onNavigate('profile') },
        { label: 'Settings', onClick: () => onNavigate('settings') },
        { label: 'Private Chat', onClick: () => onNavigate('chat') },
      ]}
      themeLabel="Toggle dark theme"
    />
  )
}
