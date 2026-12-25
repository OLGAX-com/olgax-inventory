import { SharedSidebar } from '../../shared/navigation/SharedSidebar'
import { branchNavigation, type BranchPage } from './branchNavigation'

export type { BranchPage } from './branchNavigation'

export function BranchSidebar({
  activePage,
  onNavigate,
  onLogout,
  mobileOpen,
  onMobileClose,
}: {
  activePage: BranchPage
  onNavigate: (page: BranchPage) => void
  onLogout: () => void
  mobileOpen: boolean
  onMobileClose: () => void
}) {
  return (
    <SharedSidebar
      role="Branch Manager"
      items={branchNavigation}
      activePage={activePage}
      onNavigate={onNavigate}
      onLogout={onLogout}
      mobileOpen={mobileOpen}
      onMobileClose={onMobileClose}
      navClassName="bm-navigation"
      logoutClassName="bm-logout"
    />
  )
}
