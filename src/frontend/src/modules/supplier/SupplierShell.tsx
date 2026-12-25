import { useState, type ReactNode } from 'react'
import type { Session } from '../../services/auth'
import { SharedPrivateChatPage } from '../shared/chat/SharedPrivateChatPage'
import { SharedNotifications } from '../shared/navigation/SharedNotifications'
import { SharedSidebar } from '../shared/navigation/SharedSidebar'
import { SharedTopbar } from '../shared/navigation/SharedTopbar'
import { SAMPLE_COMPANY, sampleAccount, sampleNotifications } from './data/demo/home'
import { DemoChat, DemoProfile, DemoSettings } from './pages/DemoAccount'
import { DemoHistory } from './pages/DemoHistory'
import { DemoProposals } from './pages/DemoProposals'
import { DemoTracking } from './pages/DemoTracking'
import { LiveAccount } from './pages/LiveAccount'
import { LiveHistory } from './pages/LiveHistory'
import { LiveProposals } from './pages/LiveProposals'
import { LiveTracking } from './pages/LiveTracking'
import { SupplierHome } from './pages/SupplierHome'
import { SupplierPurchaseOrders } from './pages/SupplierPurchaseOrders'
import { dashboard, match } from './services/presentation'
import { supplierPages, type SupplierPage } from './supplierPages'
import type { Portal, SupplierLowStockOpportunity } from './types/portal'

export type Theme = 'light' | 'dark'

type Props = {
  session: Session
  theme: Theme
  onThemeChange: (theme: Theme) => void
  onLogout: () => void
  /** The real supplier workspace. It is empty in Demo mode. */
  live?: Portal
}

/** Sidebar, top bar and the selected page. Demo and Real mode use the same shell. */
export function SupplierShell({ session, theme, onThemeChange, onLogout, live }: Props) {
  const [page, setPage] = useState<SupplierPage>('home')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [opportunity, setOpportunity] = useState<SupplierLowStockOpportunity | null>(null)
  const [demoProfile, setDemoProfile] = useState(sampleAccount)

  const profile = live ? live.data.profile : demoProfile
  const company = live ? profile.company || profile.name : SAMPLE_COMPANY
  const summary = live && dashboard(live.data, search)
  const info = supplierPages.find((item) => item.id === page)

  const go = (next: SupplierPage) => {
    setPage(next)
    setSearch('')
    setMobileOpen(false)
    if (next !== 'proposal') setOpportunity(null)
  }

  const pages: Record<SupplierPage, () => ReactNode> = {
    home: () => (
      <SupplierHome
        live={summary}
        company={company}
        onNavigate={go}
        onPrepareProposal={(selected) => {
          setOpportunity(selected)
          go('proposal')
        }}
      />
    ),
    orders: () => <SupplierPurchaseOrders search={search} live={live} />,
    proposal: () =>
      live ? (
        <LiveProposals portal={live} search={search} opportunity={opportunity} />
      ) : (
        <DemoProposals search={search} />
      ),
    history: () =>
      live ? <LiveHistory portal={live} search={search} /> : <DemoHistory search={search} />,
    tracking: () =>
      live ? <LiveTracking portal={live} search={search} /> : <DemoTracking search={search} />,
    chat: () =>
      session.mode === 'real' ? (
        <SharedPrivateChatPage session={session} search={search} onReauthenticate={onLogout} />
      ) : (
        <DemoChat />
      ),
    profile: () =>
      live ? (
        <LiveAccount portal={live} page="profile" />
      ) : (
        <DemoProfile profile={demoProfile} onProfileChange={setDemoProfile} />
      ),
    settings: () =>
      live ? (
        <LiveAccount portal={live} page="settings" />
      ) : (
        <DemoSettings
          profile={demoProfile}
          onProfileChange={setDemoProfile}
          theme={theme}
          onThemeChange={onThemeChange}
          username="amaya.nawarathne"
        />
      ),
  }
  const heading =
    page === 'home'
      ? {
          title: `Welcome back, ${live ? profile.name : 'Amaya'}!`,
          subtitle: 'Here is your purchase order, proposal and delivery overview.',
        }
      : info?.heading

  return (
    <div className={`portal-chrome portal-chrome--${theme} sp-shell sp-${theme}`}>
      <SharedSidebar
        role="Supplier"
        items={supplierPages.map(({ id, name, icon }) => ({ id, label: name, icon }))}
        activePage={page}
        onNavigate={go}
        onLogout={onLogout}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
        logoutClassName="sp-logout"
      />
      <div className="sp-workspace">
        <SharedTopbar
          title={company}
          subtitle="Orders, proposals & deliveries"
          role="Supplier"
          username={session.user.username}
          displayName={profile.name}
          theme={theme}
          onThemeChange={onThemeChange}
          onLogout={onLogout}
          onMenuClick={() => setMobileOpen((value) => !value)}
          mobileOpen={mobileOpen}
          search={{
            value: search,
            onChange: setSearch,
            label: 'Search supplier workspace',
            results: supplierPages
              .filter((item) => match(search, item.name))
              .map((item) => ({
                id: item.id,
                label: item.name,
                detail: 'Page',
                onSelect: () => go(item.id),
              })),
            emptyMessage: 'No matching pages. Search also filters supported lists.',
          }}
          accountActions={[
            { label: 'View Profile', onClick: () => go('profile') },
            { label: 'Settings', onClick: () => go('settings') },
            { label: 'Private Chat', onClick: () => go('chat') },
          ]}
          notifications={({ closeAccount }) => (
            <SupplierNotifications live={live} onOpen={closeAccount} onChat={() => go('chat')} />
          )}
        />
        <main className="sp-main">
          {heading && (
            <div className="sp-titlebar">
              <div>
                <p className="sp-breadcrumb">
                  SUPPLIER WORKSPACE&nbsp; / &nbsp;
                  {page === 'home' ? 'HOME' : info?.name.toUpperCase()}
                </p>
                <h1>{heading.title}</h1>
                <p className="sp-subtitle">{heading.subtitle}</p>
              </div>
            </div>
          )}
          {page !== 'chat' && live && (
            <div className="sp-live-status">
              {live.error && <span role="alert">{live.error}</span>}
              {live.busy && <span role="status">Saving…</span>}
              <button type="button" disabled={live.busy} onClick={live.reload}>
                Refresh
              </button>
            </div>
          )}
          {pages[page]()}
        </main>
      </div>
    </div>
  )
}

function SupplierNotifications({
  live,
  onOpen,
  onChat,
}: {
  live?: Portal
  onOpen: () => void
  onChat: () => void
}) {
  const [demoItems, setDemoItems] = useState(sampleNotifications)
  // The search box filters the pages, not the notifications.
  const items = live ? dashboard(live.data, '').alerts : demoItems
  const isRead = (id: string) => live?.data.events.find((event) => event.id === id)?.read ?? false
  const dismiss = (id: string) => {
    if (live) void live.save(`notifications/${id}/dismiss`, {})
    else setDemoItems((current) => current.filter((item) => item.id !== id))
  }
  const notificationsOff = live && !live.data.profile.notifications
  return (
    <SharedNotifications
      subtitle={live ? 'Updates from your supplier account' : 'Demo · Supplier notifications'}
      items={items.map((item) => ({
        id: item.id,
        title: item.title,
        detail: item.description,
        time: item.label,
        icon: item.icon === 'chat' ? 'chat' : 'requests',
        read: isRead(item.id),
        onDismiss: () => dismiss(item.id),
      }))}
      busy={live?.busy}
      onOpen={onOpen}
      onChat={onChat}
      notice={
        live?.error ||
        (notificationsOff ? 'Supplier event notifications are turned off in Settings.' : undefined)
      }
    />
  )
}
