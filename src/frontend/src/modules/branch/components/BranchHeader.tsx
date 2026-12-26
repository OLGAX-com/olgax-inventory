import { branchDisplayName } from './branchDisplayName'
import type { ReactNode } from 'react'
import { SharedTopbar } from '../../shared/navigation/SharedTopbar'
import { usePortalPageSearch } from '../../shared/navigation/usePortalPageSearch'
import { BranchNotifications } from './BranchNotifications'
import { branchNavigation, type BranchPage } from './branchNavigation'

type Theme = 'light' | 'dark'
export function BranchHeader({
  username,
  theme,
  onThemeChange,
  onLogout,
  onNavigate,
  onMenuClick,
  mobileOpen,
  branchName,
  notifications,
}: {
  branchName?: string
  notifications?: ReactNode
  username: string
  theme: Theme
  onThemeChange: (next: Theme) => void
  onLogout: () => void
  onNavigate: (page: BranchPage) => void
  onMenuClick: () => void
  mobileOpen?: boolean
}) {
  const search = usePortalPageSearch(branchNavigation, onNavigate, 'Search branch pages')
  return (
    <SharedTopbar
      title={branchName ? branchDisplayName(branchName) : 'Moratuwa Branch'}
      subtitle="Multi-branch inventory management"
      role="Branch Manager"
      username={username}
      theme={theme}
      onThemeChange={onThemeChange}
      onLogout={onLogout}
      onMenuClick={onMenuClick}
      mobileOpen={mobileOpen}
      search={search}
      notifications={({ closeAccount }) =>
        notifications ?? (
          <BranchNotifications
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
    />
  )
}
