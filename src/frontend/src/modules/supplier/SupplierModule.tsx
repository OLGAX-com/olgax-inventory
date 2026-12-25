import { SharedSidebar } from '../shared/navigation/SharedSidebar'
import { SharedTopbar } from '../shared/navigation/SharedTopbar'
import { SharedNotifications } from '../shared/navigation/SharedNotifications'
import type { PortalIconName } from '../shared/navigation/PortalIcon'
import { useSupplier } from './services/useSupplier'
import type { Portal } from './types/portal'
import type { SupplierLowStockOpportunity } from './types/portal'
import { dashboard, formatCount } from './services/presentation'
import { SharedPrivateChatPage } from '../shared/chat/SharedPrivateChatPage'
import { LiveAccount } from './pages/LiveAccount'
import { LiveProposals, LiveHistory, LiveTracking } from './pages/LiveOperations'
import './styles/supplier-live.css'
/* AUREVIX_SUPPLIER_REMAINING_FIGMA_V1: six Figma screens; preserve existing Home/Purchase Orders. */
/* AUREVIX_SUPPLIER_PURCHASE_ORDERS_FIGMA_V1: added Purchase Orders page only */
import { useState, type ReactNode } from 'react'
import type { RealSession, Session } from '../../services/auth'
import './styles/supplier.css'
import {
  SupplierProposals,
  SupplierHistory,
  SupplierTracking,
} from './pages/SupplierRemainingPages'
import {
  SupplierSharedChat,
  SupplierSharedProfile,
  SupplierSharedSettings,
} from './pages/SupplierSharedPages'
import SupplierPurchaseOrders from './pages/SupplierPurchaseOrders'
import { LowStockOpportunityCard } from './components/LowStockOpportunityCard'

type Theme = 'light' | 'dark'
type Screen =
  | 'home'
  | 'orders'
  | 'proposal'
  | 'history'
  | 'tracking'
  | 'chat'
  | 'profile'
  | 'settings'
function SupplierIcon({ name, size = 19 }: { name: string; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.85,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  }
  const paths: Record<string, ReactNode> = {
    home: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </>
    ),
    orders: (
      <>
        <path d="M8 3h8l4 4v14H4V3h4" />
        <path d="M14 3v5h6M8 12h8M8 16h8" />
      </>
    ),
    proposal: (
      <>
        <path d="M9 18h6M10 22h4M8.3 14.5a7 7 0 1 1 7.4 0c-.9.7-1.6 1.6-1.7 2.5h-4c-.1-.9-.8-1.8-1.7-2.5Z" />
      </>
    ),
    history: (
      <>
        <path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7v5l3 2" />
      </>
    ),
    tracking: (
      <>
        <path d="M3 6h11v11H3zM14 10h4l3 4v3h-7M7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM18 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />
      </>
    ),
    chat: (
      <>
        <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-5.5a8.5 8.5 0 1 1 16.1-4Z" />
      </>
    ),
    profile: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path
          d="M10 2h4l.7 2.7 2 .8 2.5-1.4 2.8 2.8-1.4 2.5.8 2L24 12l-2.6.7-.8 2 1.4 2.5-2.8 2.8-2.5-1.4-2 .8L14 22h-4l-.7-2.6-2-.8-2.5 1.4L2 17.2l1.4-2.5-.8-2L0 12l2.6-.7.8-2L2 6.8 4.8 4l2.5 1.4 2-.8Z"
          transform="translate(1.7 1.7) scale(.86)"
        />
      </>
    ),
    bell: (
      <>
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
      </>
    ),
    trash: (
      <>
        <path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15M10 10v7M14 10v7" />
      </>
    ),
    clipboard: (
      <>
        <rect x="5" y="5" width="14" height="17" rx="2" />
        <rect x="9" y="2" width="6" height="5" rx="1" />
        <path d="M9 12h6M9 16h6" />
      </>
    ),
    close: <path d="M5 5l14 14M19 5 5 19" />,
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m16 16 5 5" />
      </>
    ),
    sun: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4" />
      </>
    ),
    moon: <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z" />,
    arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
    logout: (
      <>
        <path d="M10 17l5-5-5-5M15 12H3" />
        <path d="M12 3h6a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3h-6" />
      </>
    ),
  }
  return <svg {...common}>{paths[name] || paths.home}</svg>
}
const navigation: { id: Screen; name: string; icon: string }[] = [
  { id: 'home', name: 'Supplier Portal', icon: 'home' },
  { id: 'orders', name: 'Purchase Order', icon: 'orders' },
  { id: 'proposal', name: 'Proposal', icon: 'proposal' },
  { id: 'history', name: 'History', icon: 'history' },
  { id: 'tracking', name: 'Order Tracking', icon: 'tracking' },
  { id: 'chat', name: 'Chat', icon: 'chat' },
  { id: 'profile', name: 'Profile', icon: 'profile' },
  { id: 'settings', name: 'Settings', icon: 'settings' },
]

const supplierNavIcons: Record<Screen, PortalIconName> = {
  home: 'home',
  orders: 'requests',
  proposal: 'requests',
  history: 'history',
  tracking: 'history',
  chat: 'chat',
  profile: 'profile',
  settings: 'settings',
}

type Props = {
  session: Session
  theme: Theme
  onThemeChange: (t: Theme) => void
  onLogout: () => void
  onExpired?: () => void
  onPasswordChanged?: () => void
}

export function SupplierModule(props: Props) {
  if (props.session.mode === 'real') return <LiveSupplier {...props} session={props.session} />
  return <SupplierShell {...props} />
}

function LiveSupplier(props: Props & { session: RealSession }) {
  const { portal, error, reload } = useSupplier(
    props.session,
    false,
    props.onExpired ?? props.onLogout,
    props.onPasswordChanged,
  )
  if (!portal)
    return (
      <main className="sp-shell sp-live-load">
        <section className="sp-figma-card">
          <h1>Supplier Portal</h1>
          <p role={error ? 'alert' : 'status'}>{error || 'Loading your workspace…'}</p>
          {error && (
            <button type="button" onClick={reload}>
              Retry
            </button>
          )}
          <button type="button" onClick={props.onLogout}>
            Logout
          </button>
        </section>
      </main>
    )
  return (
    <SupplierShell
      {...props}
      live={portal}
      theme={portal.data.profile.theme}
      onThemeChange={(theme) => {
        void portal.profile({ theme }).catch(() => undefined)
      }}
    />
  )
}

function SupplierShell({
  session,
  theme,
  onThemeChange,
  onLogout,
  live,
}: Props & { live?: Portal }) {
  const [screen, setScreen] = useState<Screen>('home')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [search, setSearch] = useState('')
  const home = live && dashboard(live.data, search)
  const [demoProfile, setProfile] = useState(
    live
      ? live.data.profile
      : {
          name: 'Amaya Senadheera',
          email: 'supplier@example.com',
          phone: '+94 77 000 0000',
          company: 'AUREVIX Demo Supplier',
        },
  )
  const [notice, setNotice] = useState('')
  const [proposalOpportunity, setProposalOpportunity] =
    useState<SupplierLowStockOpportunity | null>(null)
  const profile = live ? live.data.profile : demoProfile
  const [demoNotifications, setNotifications] = useState(
    live
      ? []
      : [
          {
            id: 'purchase',
            title: 'Purchase order awaiting response',
            description: 'PO-2401 · Fresh Milk 1L · 240 units',
            label: 'ACTION REQUIRED',
            icon: 'clipboard',
          },
          {
            id: 'delivery',
            title: 'Delivery status updated',
            description: 'DEL-202 · Shipment is in transit',
            label: 'DELIVERY UPDATE',
            icon: 'tracking',
          },
        ],
  )
  const notifications = home ? home.alerts : demoNotifications
  const [dialog, setDialog] = useState<{
    title: string
    body: string
    run?: () => void
    action?: string
  } | null>(null)
  const go = (next: Screen) => {
    setScreen(next)
    setSearch('')
    setMobileOpen(false)
    setNotice('')
    if (next !== 'proposal') setProposalOpportunity(null)
  }
  const prepareOpportunity = (opportunity: SupplierLowStockOpportunity) => {
    setProposalOpportunity(opportunity)
    go('proposal')
  }
  const pageName = navigation.find((n) => n.id === screen)?.name || 'Supplier Portal'
  return (
    <div className={`portal-chrome portal-chrome--${theme} sp-shell sp-${theme}`}>
      <SharedSidebar
        role="Supplier"
        items={navigation.map((item) => ({
          id: item.id,
          label: item.name,
          icon: supplierNavIcons[item.id],
        }))}
        activePage={screen}
        onNavigate={go}
        onLogout={onLogout}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
        logoutClassName="sp-logout"
      />
      <div className="sp-workspace">
        <SharedTopbar
          title={live ? profile.company || profile.name : 'LankaTrade Distributors'}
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
            results: navigation
              .filter((item) => item.name.toLowerCase().includes(search.trim().toLowerCase()))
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
            <SharedNotifications
              subtitle={
                live ? 'Updates from your supplier account' : 'Demo · Supplier notifications'
              }
              items={notifications.map((n) => ({
                id: n.id,
                title: n.title,
                detail: n.description,
                time: n.label,
                icon: n.icon === 'chat' ? 'chat' : 'requests',
                read: live ? (live.data.events.find((e) => e.id === n.id)?.read ?? false) : false,
                onDismiss: () => {
                  if (live) void live.save('notifications/' + n.id + '/dismiss', {})
                  else setNotifications((v) => v.filter((x) => x.id !== n.id))
                },
              }))}
              busy={live?.busy}
              onOpen={closeAccount}
              onChat={() => go('chat')}
              notice={
                live?.error ||
                (live && !live.data.profile.notifications
                  ? 'Supplier event notifications are turned off in Settings.'
                  : undefined)
              }
            />
          )}
        />
        <main className="sp-main">
          {!['chat', 'profile', 'settings'].includes(screen) && (
            <div className="sp-titlebar">
              <div>
                <p className="sp-breadcrumb">
                  SUPPLIER WORKSPACE&nbsp; / &nbsp;
                  {screen === 'home' ? 'HOME' : pageName.toUpperCase()}
                </p>
                <h1>
                  {screen === 'home'
                    ? live
                      ? 'Welcome back, ' + profile.name + '!'
                      : 'Welcome back, Amaya!'
                    : (
                        {
                          orders: 'Purchase Orders',
                          proposal: 'Product Proposals',
                          history: 'History & Activity',
                          tracking: 'Order Tracking',
                          chat: 'Private Chat',
                          profile: 'My Profile',
                          settings: 'Settings',
                        } as Record<string, string>
                      )[screen] || pageName}
                </h1>
                <p className="sp-subtitle">
                  {screen === 'home'
                    ? 'Here is your purchase order, proposal and delivery overview.'
                    : screen === 'orders'
                      ? 'Track purchasing requests, warehouse supply and product returns in one place.'
                      : (
                          {
                            proposal:
                              'Introduce new products and offer competitive prices directly to Purchasing Manager.',
                            history:
                              'A read-only record of previous supplier orders, proposals, deliveries and warehouse returns.',
                            tracking:
                              'Manually report dispatch progress, review warehouse receipts and manage supplier invoices.',
                            chat: 'Contact registered AUREVIX users about purchase orders, proposals and deliveries.',
                            profile:
                              'Manage your supplier details, business information and contact preferences.',
                            settings:
                              'Manage your supplier account, appearance and password security.',
                          } as Record<string, string>
                        )[screen] || 'Supplier workspace • fictional demonstration data'}
                </p>
              </div>
            </div>
          )}
          {screen !== 'chat' && live && (
            <div className="sp-live-status">
              {live.error && <span role="alert">{live.error}</span>}
              {live.busy && <span role="status">Saving…</span>}
              <button type="button" disabled={live.busy} onClick={live.reload}>
                Refresh
              </button>
            </div>
          )}
          {screen !== 'chat' && notice && (
            <div className="sp-notice" role="status">
              {notice}
              <button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}>
                ×
              </button>
            </div>
          )}
          {screen === 'home' && (
            <>
              <div className="sp-figma-demo">
                {live ? profile.company || profile.name : 'LankaTrade Distributors'}
              </div>
              <section className="sp-focus" aria-label="Priority alert">
                <span className="sp-focus-rail" />
                <span className="sp-focus-icon">
                  <SupplierIcon name="orders" size={24} />
                </span>
                <div>
                  <strong>
                    {home
                      ? home.awaiting
                        ? 'Purchase orders awaiting your reply: ' + home.awaiting
                        : 'No purchase orders are awaiting your reply.'
                      : 'Your next priority: respond to 3 purchase orders awaiting confirmation.'}
                  </strong>
                  <p>Review new orders and update delivery progress before the next dispatch.</p>
                </div>
              </section>
              <section className="sp-figma-kpis" aria-label="Supplier metrics">
                {[
                  {
                    title: 'OPEN PURCHASE ORDERS',
                    number: home ? formatCount(home.open) : '07',
                    hint: 'Currently active orders',
                    icon: 'orders',
                    tone: 'blue',
                  },
                  {
                    title: 'AWAITING RESPONSE',
                    number: home ? formatCount(home.awaiting) : '03',
                    hint: 'Need your attention',
                    icon: 'clipboard',
                    tone: 'amber',
                  },
                  {
                    title: 'ACTIVE PROPOSALS',
                    number: home ? formatCount(home.proposals) : '06',
                    hint: 'Under negotiation',
                    icon: 'proposal',
                    tone: 'teal',
                  },
                  {
                    title: 'DELIVERIES',
                    number: home ? formatCount(home.deliveries) : '04',
                    hint: 'Dispatched or scheduled',
                    icon: 'tracking',
                    tone: 'green',
                  },
                ].map((item) => (
                  <article className={`sp-figma-kpi sp-kpi-${item.tone}`} key={item.title}>
                    <span className="sp-kpi-label">{item.title}</span>
                    <span className="sp-kpi-icon">
                      <SupplierIcon name={item.icon} size={22} />
                    </span>
                    <strong>{item.number}</strong>
                    <small>{item.hint}</small>
                  </article>
                ))}
              </section>
              {live && (
                <section
                  className="sp-figma-card sp-low-stock-opportunities"
                  aria-label="Shared product requirements"
                >
                  <div className="sp-figma-card-heading">
                    <div>
                      <h2>Product requirements shared with you</h2>
                      <p>Purchasing requirements selected for your Supplier account</p>
                    </div>
                  </div>
                  {!home?.opportunities.length && (
                    <p className="sp-live-empty">No shared product requirements are available.</p>
                  )}
                  {home?.opportunities.map((opportunity) => (
                    <LowStockOpportunityCard
                      key={opportunity.id}
                      opportunity={opportunity}
                      onPrepare={prepareOpportunity}
                    />
                  ))}
                </section>
              )}
              <div className="sp-figma-middle">
                <section className="sp-figma-card sp-orders-card">
                  <div className="sp-figma-card-heading">
                    <div>
                      <h2>Recent Purchase Orders</h2>
                      <p>Monitor incoming orders and response statuses</p>
                    </div>
                    <button className="sp-view-all" onClick={() => go('orders')}>
                      VIEW ALL&nbsp; →
                    </button>
                  </div>
                  <div className="sp-figma-order-table">
                    <div className="sp-order-table-header">
                      <span>PURCHASE ORDER</span>
                      <span>ITEMS</span>
                      <span>EXPECTED</span>
                      <span>STATUS</span>
                    </div>
                    {home && !home.recent.length && (
                      <p className="sp-live-empty">No matching orders.</p>
                    )}
                    {(home
                      ? home.recent
                      : [
                          {
                            id: 'PO-2401',
                            desc: 'New order',
                            item: 'Fresh Milk 1L',
                            qty: '240 units',
                            date: '24 Oct 2026',
                            status: 'Awaiting reply',
                            tone: 'amber',
                          },
                          {
                            id: 'PO-2402',
                            desc: 'Confirmed order',
                            item: 'Rice 5kg',
                            qty: '120 units',
                            date: '22 Oct 2026',
                            status: 'Accepted',
                            tone: 'green',
                          },
                          {
                            id: 'PO-2403',
                            desc: 'Quantity query',
                            item: 'Cleaning Liquid',
                            qty: '80 units',
                            date: '26 Oct 2026',
                            status: 'Needs review',
                            tone: 'amber',
                          },
                          {
                            id: 'PO-2404',
                            desc: 'Dispatch planning',
                            item: 'Bottled Juice 1L',
                            qty: '160 units',
                            date: '28 Oct 2026',
                            status: 'Preparing',
                            tone: 'blue',
                          },
                        ]
                    ).map((o) => (
                      <button
                        type="button"
                        key={o.id}
                        className="sp-figma-order-row"
                        onClick={() => go('orders')}
                      >
                        <span>
                          <strong>{o.id}</strong>
                          <small>{o.desc}</small>
                        </span>
                        <span>
                          <strong>{o.item}</strong>
                          <small>{o.qty}</small>
                        </span>
                        <span>{o.date}</span>
                        <span>
                          <em className={`sp-figma-status sp-status-${o.tone}`}>{o.status}</em>
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
                <section className="sp-figma-card sp-pipeline-card">
                  <div className="sp-figma-card-heading">
                    <div>
                      <h2>Delivery Pipeline</h2>
                      <p>Current dispatch and invoice activity</p>
                    </div>
                  </div>
                  <div className="sp-pipeline-list">
                    {home && !home.pipeline.length && (
                      <p className="sp-live-empty">No matching deliveries.</p>
                    )}
                    {(home
                      ? home.pipeline
                      : [
                          {
                            id: 'DEL-201 · PO-2401',
                            description: 'Goods dispatched to warehouse',
                            status: 'Dispatched',
                            tone: 'green',
                            icon: 'tracking',
                          },
                          {
                            id: 'DEL-202 · PO-2402',
                            description: 'Shipment currently in transit',
                            status: 'In transit',
                            tone: 'blue',
                            icon: 'tracking',
                          },
                          {
                            id: 'INV-701 · PO-2401',
                            description: 'Digital invoice has been issued',
                            status: 'Invoice issued',
                            tone: 'teal',
                            icon: 'orders',
                          },
                        ]
                    ).map((a) => (
                      <article className="sp-pipeline-entry" key={a.id}>
                        <span className={`sp-pipeline-icon sp-kpi-${a.tone}`}>
                          <SupplierIcon name={a.icon} size={22} />
                        </span>
                        <div>
                          <strong>{a.id}</strong>
                          <small>{a.description}</small>
                          <em className={`sp-pipeline-state sp-txt-${a.tone}`}>{a.status}</em>
                        </div>
                      </article>
                    ))}
                  </div>
                  <button className="sp-track-link" onClick={() => go('tracking')}>
                    View order tracking &nbsp; →
                  </button>
                </section>
              </div>
              <section className="sp-figma-card sp-quick-card">
                <div className="sp-figma-card-heading">
                  <div>
                    <h2>Quick Actions</h2>
                    <p>Continue important supplier activities from one place</p>
                  </div>
                </div>
                <div className="sp-figma-quick-grid">
                  {[
                    {
                      title: 'Review Purchase Orders',
                      desc: 'Respond to incoming orders',
                      link: 'Open Purchase Order',
                      tone: 'blue',
                      icon: 'orders',
                      target: 'orders' as Screen,
                    },
                    {
                      title: 'Create a Proposal',
                      desc: 'Suggest a new product for review',
                      link: 'Open Proposal',
                      tone: 'teal',
                      icon: 'proposal',
                      target: 'proposal' as Screen,
                    },
                    {
                      title: 'Track an Order',
                      desc: 'Share dispatch and tracking status',
                      link: 'Open Order Tracking',
                      tone: 'green',
                      icon: 'tracking',
                      target: 'tracking' as Screen,
                    },
                  ].map((item) => (
                    <button
                      type="button"
                      className="sp-quick-tile"
                      key={item.title}
                      onClick={() => go(item.target)}
                    >
                      <span className={`sp-quick-icon sp-kpi-${item.tone}`}>
                        <SupplierIcon name={item.icon} size={22} />
                      </span>
                      <span className="sp-quick-copy">
                        <strong>{item.title}</strong>
                        <small>{item.desc}</small>
                        <em className={`sp-txt-${item.tone}`}>{item.link} &nbsp; →</em>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            </>
          )}
          {screen === 'orders' && <SupplierPurchaseOrders search={search} live={live} />}
          {screen === 'proposal' &&
            (live ? (
              <LiveProposals portal={live} search={search} opportunity={proposalOpportunity} />
            ) : (
              <SupplierProposals search={search} />
            ))}
          {screen === 'history' &&
            (live ? (
              <LiveHistory portal={live} search={search} />
            ) : (
              <SupplierHistory search={search} />
            ))}
          {screen === 'tracking' &&
            (live ? (
              <LiveTracking portal={live} search={search} />
            ) : (
              <SupplierTracking search={search} />
            ))}
          {screen === 'chat' &&
            (session.mode === 'real' ? (
              <SharedPrivateChatPage
                session={session}
                search={search}
                onReauthenticate={onLogout}
              />
            ) : (
              <SupplierSharedChat />
            ))}
          {screen === 'profile' &&
            (live ? (
              <LiveAccount portal={live} page="profile" />
            ) : (
              <SupplierSharedProfile profile={profile} onProfileChange={setProfile} />
            ))}
          {screen === 'settings' &&
            (live ? (
              <LiveAccount portal={live} page="settings" />
            ) : (
              <SupplierSharedSettings
                profile={profile}
                onProfileChange={setProfile}
                theme={theme}
                onThemeChange={onThemeChange}
                username="amaya.nawarathne"
              />
            ))}
        </main>
      </div>
      {dialog && (
        <div
          className="sp-dialog-overlay"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDialog(null)
          }}
        >
          <div
            className="sp-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sp-dialog-title"
          >
            <h2 id="sp-dialog-title">{dialog.title}</h2>
            <p>{dialog.body}</p>
            <div className="sp-dialog-actions">
              <button type="button" className="sp-secondary" onClick={() => setDialog(null)}>
                Cancel
              </button>
              {dialog.run && (
                <button
                  type="button"
                  className="sp-primary"
                  onClick={() => {
                    dialog.run?.()
                    setDialog(null)
                  }}
                >
                  {dialog.action || 'Confirm'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
