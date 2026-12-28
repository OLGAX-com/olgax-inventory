import { lazy, Suspense, useState } from 'react'
import { StaffHeaderView, StaffSidebar } from '../../branch-staff/components/StaffChrome'
import type { StaffPage } from '../../branch-staff/types/staffTypes'
import { SharedPrivateChatPage } from '../../shared/chat/SharedPrivateChatPage'
import type { RealSession } from '../../../services/auth'
import { BranchHeader } from '../components/BranchHeader'
import { BranchSidebar } from '../components/BranchSidebar'
import { HomePage } from '../pages/HomePage'
import { BranchWorkflow } from './BranchWorkflow'
import { ManagerNotifications } from './ManagerNotifications'
import { PasswordSettings } from './PasswordSettings'
import { PersonalProfile } from './PersonalProfile'
import { RealStaffHome } from './RealStaffHome'
import { useBranchWorkspace } from './useBranchWorkspace'
import '../styles/real.css'

// Vite sets this value. It is true only when the development preview is switched on.
declare const __AUREVIX_MANAGER_PREVIEW__: boolean
const Preview =
  typeof __AUREVIX_MANAGER_PREVIEW__ !== 'undefined' && __AUREVIX_MANAGER_PREVIEW__
    ? lazy(() => import('./preview/ManagerPreview'))
    : null

type Theme = 'light' | 'dark'
type Props = {
  session: RealSession
  theme: Theme
  onThemeChange: (theme: Theme) => void
  onLogout: () => void
  onExpired: () => void
  onPasswordChanged?: () => void
}

/** The Real mode portal of one branch. Managers and staff share the data but not the screens. */
export function BranchWorkspace({
  session,
  theme,
  onThemeChange,
  onLogout,
  onExpired,
  onPasswordChanged,
}: Props) {
  const { user } = session
  const manager = user.roles.includes('BranchManager')
  const [page, setPage] = useState('home')
  const [menuOpen, setMenuOpen] = useState(false)
  const { data, error, notice, busy, refresh, save, loadProducts, clearMessages } =
    useBranchWorkspace(session, onThemeChange, onExpired, page === 'requests')

  const navigate = (nextPage: string) => {
    if (manager) setMenuOpen(false)
    setPage(nextPage)
    if (data) clearMessages()
  }

  const notifications = (
    <ManagerNotifications
      key={page}
      data={data}
      userId={user.id}
      manager={manager}
      busy={busy}
      onMarkRead={() => void save('notifications/read', 'PUT', {})}
      onChat={() => navigate('chat')}
      deliveryPreview={
        manager && data && Preview ? (
          <Suspense fallback={null}>
            <Preview page="notifications" />
          </Suspense>
        ) : null
      }
    />
  )
  const header = {
    username: user.username,
    theme,
    onThemeChange: (nextTheme: Theme) => void save('settings', 'PUT', { theme: nextTheme }),
    onLogout,
    onNavigate: navigate,
    mobileOpen: menuOpen,
    branchName: data?.member.name ?? 'Branch workspace',
    notifications,
  }

  function openPage() {
    if (!data) return null
    if (page === 'home')
      return manager ? (
        <HomePage workspace={data} onNavigate={navigate} />
      ) : (
        <RealStaffHome data={data} user={user} navigate={navigate} save={save} />
      )
    if (page === 'profile')
      return <PersonalProfile session={session} data={data} save={save} onExpired={onExpired} />
    const staffClass = page === 'settings' ? 'bs-shared-settings' : 'branch-forms'
    return (
      <div className={manager ? 'bm-manager-forms' : staffClass}>
        <BranchWorkflow
          key={page}
          data={data}
          page={page}
          manager={manager}
          actor={user.id}
          loadProducts={loadProducts}
          error={error}
          save={save}
          passwordPanel={
            <PasswordSettings
              session={session}
              onExpired={onExpired}
              onPasswordChanged={onPasswordChanged}
              manager={manager}
            />
          }
        />
      </div>
    )
  }

  const content =
    page === 'chat' ? (
      <SharedPrivateChatPage session={session} search="" onReauthenticate={onLogout} />
    ) : (
      <>
        {error && (
          <p role="alert">
            {error} <button onClick={() => void refresh()}>Reload</button>
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
        {!data && !error && <p role="status">Loading branch workspace…</p>}
        {data && (
          <>
            {manager && page !== 'inventory' && page !== 'requests' && Preview && (
              <span className="bm-preview-indicator">
                Development preview · sample panels are labelled
              </span>
            )}
            {!manager && (
              <button className="branch-refresh" disabled={busy} onClick={() => void refresh()}>
                Refresh
              </button>
            )}
            <fieldset className="branch-content" disabled={busy}>
              {openPage()}
            </fieldset>
            {manager && page !== 'inventory' && page !== 'requests' && Preview && (
              <Suspense fallback={<p role="status">Loading preview…</p>}>
                <Preview key={page} page={page} />
              </Suspense>
            )}
          </>
        )}
      </>
    )

  if (manager)
    return (
      <div
        className={`portal-chrome portal-chrome--${theme} bm-shell bm-real-manager bm-shell--${theme}`}
      >
        <BranchSidebar
          activePage={page}
          onNavigate={navigate}
          onLogout={onLogout}
          mobileOpen={menuOpen}
          onMobileClose={() => setMenuOpen(false)}
        />
        <div className="bm-workspace">
          <BranchHeader {...header} onMenuClick={() => setMenuOpen(true)} />
          <main className="bm-main">{content}</main>
        </div>
      </div>
    )
  return (
    <div className={`portal-chrome portal-chrome--${theme} bs-shell bs-shell--${theme}`}>
      <StaffSidebar
        page={page as StaffPage}
        setPage={navigate}
        onLogout={onLogout}
        mobileOpen={menuOpen}
        setMobileOpen={setMenuOpen}
      />
      <div className="bs-workspace">
        <StaffHeaderView
          {...header}
          onMenu={() => setMenuOpen(true)}
          profile={{ photo: '', displayName: data?.member.fullName ?? user.username }}
        />
        <main className="bs-content">{content}</main>
      </div>
    </div>
  )
}
