import { useEffect, type ReactNode } from 'react'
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
export function StaffTitle({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow?: string
  title: string
  description: string
  children?: ReactNode
}) {
  return (
    <div className="bs-page-title">
      <div>
        {eyebrow && <span className="bs-eyebrow">STAFF WORKSPACE / {eyebrow.toUpperCase()}</span>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children ?? <span className="bs-branch-chip">Moratuwa Branch</span>}
    </div>
  )
}
export function StaffMetrics({
  cards,
}: {
  cards: { title: string; value: string; detail: string }[]
}) {
  return (
    <div className="bs-metrics">
      {cards.map((x) => (
        <article className="bs-metric" key={x.title}>
          <small>{x.title}</small>
          <strong>{x.value}</strong>
          <p>{x.detail}</p>
        </article>
      ))}
    </div>
  )
}
export function StaffPanel({
  title,
  description,
  children,
  extra,
}: {
  title: string
  description?: string
  children: ReactNode
  extra?: React.ReactNode
}) {
  return (
    <section className="bs-panel">
      <div className="bs-panel-head">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {extra}
      </div>
      {children}
    </section>
  )
}
export function StaffPill({ status }: { status: string }) {
  const tone = /approved|completed|updated|resolved|scanned|active/i.test(status)
    ? 'green'
    : /high|damaged|expired|rejected/i.test(status)
      ? 'red'
      : /pending|progress|review|flagged/i.test(status)
        ? 'amber'
        : 'blue'
  return <span className={`bs-pill bs-pill--${tone}`}>{status}</span>
}
export function StaffDialog({
  title,
  message,
  details,
  back,
  onClose,
}: {
  title: string
  message: string
  details?: React.ReactNode
  back: string
  onClose: () => void
}) {
  useEffect(() => {
    const cb = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', cb)
    return () => document.removeEventListener('keydown', cb)
  }, [onClose])
  return (
    <div
      className="bs-modal-scrim"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <section className="bs-modal" role="dialog" aria-modal="true" aria-label={title}>
        <button type="button" className="bs-modal-close" onClick={onClose} aria-label="Close">
          ×
        </button>
        <div className="bs-success-halo">
          <span>✓</span>
        </div>
        <span className="bs-success-badge">ACTION RECORDED</span>
        <h2>{title}</h2>
        <p>{message}</p>
        {details && <div className="bs-modal-summary">{details}</div>}
        <button className="bs-primary bs-modal-back" type="button" onClick={onClose}>
          ← &nbsp; {back}
        </button>
        <small>This is a browser-local demo. No backend action was performed.</small>
      </section>
    </div>
  )
}
