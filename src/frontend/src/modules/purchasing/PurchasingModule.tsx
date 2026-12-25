import { BranchRequests } from './pages/BranchRequests'
import { IssuedOrders } from './pages/IssuedOrders'
import { purchasingNavigation } from './components/purchasingNavigation'
import { SupplierInbox } from '../supplier/pages/SupplierInbox'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Session } from '../../services/auth'
import type { Theme } from './types/types'
import type {
  PurchasingPreferences,
  PurchasingRoute,
  PurchasingWorkspaceService,
  WorkspaceSnapshot,
} from './types/domain'
import { createWorkspaceService } from './services/workspaceService'
import { parsePurchasingRoute, routeHash, screenNames } from './utils/workspace'
import { DEFAULT_REPORT_PERIOD_DAYS } from './utils/reportPeriods'
import { emptyFilters } from './utils/dashboard'
import { PurchasingLayout } from './components/PurchasingLayout'
import { FeedbackDialog, type DialogContent } from './components/FeedbackDialog'
import { DashboardContent } from './pages/PurchasingDashboard'
import { LowStockPage } from './pages/LowStockPage'
import { ReportsPage } from './pages/ReportsPage'
import { PurchaseOrderEditor } from './pages/PurchaseOrderEditor'
import { OrderDetailsPage } from './pages/OrderDetailsPage'
import { SupplierComparisonPage } from './pages/SupplierComparisonPage'
import { RealSupplierComparisonPage } from './pages/RealSupplierComparisonPage'
import { RealPurchasingPreferencesPage } from './pages/RealPurchasingPreferencesPage'
import { ProposalsPage } from './pages/ProposalsPage'
import { HistoryPage } from './pages/HistoryPage'
import { SharedPrivateChatPage } from '../shared/chat/SharedPrivateChatPage'
import './styles/workspace.css'
import { DeliveryTrackingPage } from './delivery/DeliveryTrackingPage'
import { RealDeliveryReceiptsPage } from './delivery/RealDeliveryReceiptsPage'
import { AccountSections, AccountWorkspace } from './account/AccountWorkspace'
import { RealDraftDashboard } from './pages/RealDraftDashboard'
import { RealDraftReportsPage } from './pages/RealDraftReportsPage'
import { RealDraftHistoryPage } from './pages/RealDraftHistoryPage'
import { RealLowStockPage } from './pages/RealLowStockPage'
import { supplierApi } from '../supplier/services/supplierApi'
import type { Workspace as SupplierWorkspace } from '../supplier/types/portal'
import type { PortalNotification } from '../shared/navigation/SharedNotifications'
import './styles/real.css'

type LoadState = (
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; snapshot: WorkspaceSnapshot }
) & { mode: Session['mode'] }
export function PurchasingModule({
  session,
  theme,
  onThemeChange,
  onLogout,
  onExpired,
  onPasswordChanged,
  service,
  pilotOnly = false,
}: {
  session: Session
  theme: Theme
  onThemeChange: (theme: Theme) => void
  onLogout: () => void
  onExpired?: () => void
  onPasswordChanged?: () => void
  service?: PurchasingWorkspaceService
  pilotOnly?: boolean
}) {
  const adapter = useMemo(
    () => service ?? createWorkspaceService(session.mode),
    [service, session.mode],
  )
  const [state, setState] = useState<LoadState>({ status: 'loading', mode: session.mode })
  const [attempt, setAttempt] = useState(0)
  const [buyerUpdates, setBuyerUpdates] = useState<{
    account: Session
    workspace?: SupplierWorkspace
    notice?: string
  } | null>(null)
  const [notificationAttempt, setNotificationAttempt] = useState(0)
  useEffect(() => {
    if (session.mode !== 'real') return
    const controller = new AbortController()
    // Use the existing buyer-scoped Supplier workspace endpoint; it exposes no buyer read/dismiss command.
    void Promise.resolve()
      .then(() => supplierApi(session, true).load(controller.signal))
      .then((data) => {
        if (!controller.signal.aborted) setBuyerUpdates({ account: session, workspace: data })
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setBuyerUpdates({ account: session, notice: 'Supplier updates could not be loaded.' })
      })
    return () => controller.abort()
  }, [session, notificationAttempt])
  const parseRoute = useCallback(() => parsePurchasingRoute(location.hash), [])
  const [route, setRoute] = useState(parseRoute)
  const [search, setSearch] = useState(
    route.screen === 'P06' && session.mode === 'real' ? (route.alertId ?? '') : '',
  )
  const [filters, setFilters] = useState(emptyFilters)
  const [displayDensity, setDisplayDensity] = useState<'comfortable' | 'compact'>('comfortable')
  const [preferences, setPreferences] = useState<PurchasingPreferences | null>(null)
  const [preferencesUnavailable, setPreferencesUnavailable] = useState(false)
  const [dialog, setDialog] = useState<DialogContent | null>(null)
  const dirty = useRef(false)
  const currentHash = useRef(routeHash(route))
  const onAccountDirty = useCallback((value: boolean) => {
    dirty.current = value
  }, [])
  useEffect(() => {
    let active = true
    adapter
      .getWorkspace()
      .then((snapshot) => {
        if (active) setState({ status: 'ready', snapshot, mode: session.mode })
      })
      .catch(() => {
        if (active) setState({ status: 'error', mode: session.mode })
      })
    return () => {
      active = false
    }
  }, [adapter, attempt, session.mode])
  useEffect(() => {
    if (session.mode !== 'real' || !adapter.getPurchasingPreferences) return
    let active = true
    adapter
      .getPurchasingPreferences()
      .then((result) => {
        if (!active) return
        setPreferences(result)
        setPreferencesUnavailable(false)
        setDisplayDensity(result.displayDensity)

        if (!location.hash || location.hash === '#') {
          setSearch(result.defaultSearchText)
          setFilters((current) => ({ ...current, search: result.defaultSearchText }))
          const preferredRoute: PurchasingRoute = { screen: result.defaultScreen }
          currentHash.current = routeHash(preferredRoute)
          history.replaceState(null, '', currentHash.current)
          setRoute(preferredRoute)
        }
      })
      .catch(() => {
        if (active) setPreferencesUnavailable(true)
      })
    return () => {
      active = false
    }
  }, [adapter, session.mode])
  const onPreferencesChange = useCallback((value: PurchasingPreferences) => {
    setPreferences(value)
    setPreferencesUnavailable(false)
    setDisplayDensity(value.displayDensity)
  }, [])
  useEffect(() => {
    const change = () => {
      const next = parseRoute()
      if (dirty.current && routeHash(next) !== currentHash.current) {
        history.replaceState(null, '', currentHash.current)
        setDialog({
          title: 'Unsaved changes',
          message: 'Discard these unsaved edits and leave this page?',
          primary: {
            label: 'Discard edits',
            run: () => {
              dirty.current = false
              location.hash = routeHash(next)
              setDialog(null)
            },
          },
          secondary: { label: 'Keep editing', run: () => setDialog(null) },
        })
        return
      }
      if (/^#\/purchasing\/P10(?:\?|$)/.test(location.hash))
        history.replaceState(null, '', routeHash(next))
      if (session.mode === 'real' && ['P01', 'P03', 'P08', 'P11'].includes(next.screen))
        setNotificationAttempt((value) => value + 1)
      currentHash.current = routeHash(next)
      setRoute(next)
      setSearch(next.screen === 'P06' && session.mode === 'real' ? (next.alertId ?? '') : '')
      setFilters(emptyFilters)
      window.scrollTo(0, 0)
    }
    if (/^#\/purchasing\/P10(?:\?|$)/.test(location.hash))
      history.replaceState(null, '', currentHash.current)
    const unload = (event: BeforeUnloadEvent) => {
      if (dirty.current) {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    window.addEventListener('hashchange', change)
    window.addEventListener('beforeunload', unload)
    return () => {
      window.removeEventListener('hashchange', change)
      window.removeEventListener('beforeunload', unload)
    }
  }, [parseRoute, session.mode])
  useEffect(() => {
    if (document.querySelector('.p-dialog[open]')) return
    const heading = document.querySelector<HTMLElement>('.p01-content h1')
    if (heading) {
      heading.tabIndex = -1
      heading.focus({ preventScroll: true })
    }
  }, [route])
  const guard = (action: () => void) => {
    if (!dirty.current) {
      action()
      return
    }
    setDialog({
      title: 'Unsaved changes',
      message: 'Discard these unsaved edits?',
      primary: {
        label: 'Discard edits',
        run: () => {
          dirty.current = false
          setDialog(null)
          action()
        },
      },
      secondary: { label: 'Keep editing', run: () => setDialog(null) },
    })
  }
  const navigate = (next: PurchasingRoute) =>
    guard(() => {
      location.hash = routeHash(next)
    })
  const refresh = async () => {
    try {
      setState({ status: 'ready', snapshot: await adapter.getWorkspace(), mode: session.mode })
    } catch (error) {
      setState({ status: 'error', mode: session.mode })
      throw error
    }
  }
  const view = state.mode === session.mode ? state : { status: 'loading' as const }
  const reset = () =>
    setDialog({
      title: 'Reset Purchasing demo data?',
      message:
        'This removes only Purchasing drafts and review notes in this browser. Login, theme, and other modules are preserved. This cannot be undone.',
      primary: {
        label: 'Reset Demo Data',
        run: () => {
          void adapter
            .resetDemoData()
            .then((snapshot) => {
              dirty.current = false
              setState({ status: 'ready', snapshot, mode: session.mode })
              setDialog(null)
              navigate({ screen: 'P01' })
            })
            .catch(() =>
              setDialog({
                kind: 'error',
                title: 'Reset unavailable',
                message: 'The service could not reset demo data.',
              }),
            )
        },
      },
      secondary: { label: 'Cancel', run: () => setDialog(null) },
    })
  const notificationItems: PortalNotification[] =
    session.mode === 'demo' && view.status === 'ready'
      ? view.snapshot.data.notifications.map((item) => ({
          id: item.id,
          title: item.title,
          detail:
            item.body +
            (item.documentReference
              ? ' · Sample document reference: ' + item.documentReference
              : ''),
          time: item.at,
          icon: 'requests',
          readOnly: true,
          onOpen: () => navigate({ screen: 'P05', orderId: item.orderId }),
        }))
      : session.mode === 'real' && buyerUpdates?.account === session
        ? (buyerUpdates.workspace?.events ?? [])
            .filter((event) => event.incoming && !event.dismissed)
            .map((item) => ({
              id: item.id,
              title: [item.kind, item.reference].join(' ').trim(),
              detail: [item.status, item.text].filter(Boolean).join(' · '),
              time: new Date(item.at).toLocaleString(),
              read: item.read,
              readOnly: true,
              icon: item.kind === 'Chat' ? 'chat' : 'requests',
              onOpen: () => {
                const order = buyerUpdates.workspace?.orders.find(
                  (order) => order.reference === item.reference,
                )
                navigate(order ? { screen: 'P11', deliveryId: order.id } : { screen: 'P07' })
              },
            }))
        : []
  const notificationNotice =
    session.mode === 'real'
      ? buyerUpdates?.account !== session
        ? 'Loading supplier updates…'
        : buyerUpdates.notice
      : view.status !== 'ready'
        ? 'Purchasing inbox is not available yet.'
        : undefined
  const supplierState = buyerUpdates?.account === session ? buyerUpdates : undefined
  const issuedOrders = session.mode === 'real' &&
    (['P03', 'P08', 'P11'].includes(route.screen) ||
      (route.screen === 'P01' && view.status === 'error')) && (
      <IssuedOrders
        key={'issued-' + routeHash(route)}
        workspace={supplierState?.workspace}
        error={supplierState?.notice}
        refresh={() => setNotificationAttempt((value) => value + 1)}
        route={route}
        navigate={navigate}
        search={search}
        onSearch={setSearch}
      />
    )
  const hasOwnHeading = route.screen === 'P09' || route.screen === 'P10Settings'
  const needsWorkspace =
    route.screen !== 'P09' &&
    (session.mode === 'demo' || !['P02', 'P07', 'P10Settings', 'P11'].includes(route.screen))
  const pageLabel = purchasingNavigation.find((item) => item.target === route.screen)?.label
  const ready = view.status === 'ready' ? view.snapshot : null
  const dashboardShowsMode = route.screen === 'P01' && session.mode === 'real' && !!ready
  const props = ready
    ? {
        data: ready.data,
        route,
        navigate,
        search,
        onSearch: setSearch,
        notify: setDialog,
        service: adapter,
        onChanged: refresh,
        onDirty: (value: boolean) => {
          dirty.current = value
        },
      }
    : null
  return (
    <PurchasingLayout
      user={session.user}
      theme={theme}
      onThemeChange={onThemeChange}
      onLogout={() =>
        guard(() => {
          history.replaceState(null, '', location.pathname)
          onLogout()
        })
      }
      screen={route.screen}
      searchEnabled={
        (session.mode === 'real' || route.screen !== 'P05') &&
        !['P04', 'P10Settings'].includes(route.screen) &&
        (session.mode === 'real' || route.screen !== 'P03')
      }
      onNavigate={navigate}
      notificationItems={notificationItems}
      notificationNotice={notificationNotice}
      onNotificationsOpen={
        session.mode === 'real' ? () => setNotificationAttempt((value) => value + 1) : undefined
      }
      onReset={session.mode === 'demo' ? () => guard(reset) : undefined}
      allowedScreens={
        pilotOnly
          ? ['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08', 'P09', 'P10Settings', 'P11']
          : undefined
      }
      realPilot={pilotOnly}
      search={search}
      onSearch={(value) => {
        setSearch(value)
        setFilters({ ...filters, search: value })
      }}
    >
      <main
        className={`p01-content p-content p-screen-${route.screen}${session.mode === 'real' && displayDensity === 'compact' ? ' p-purchasing-density-compact' : ''}`}
        data-settings-section={
          route.screen === 'P10Settings' ? (route.section ?? 'profile') : undefined
        }
      >
        {!hasOwnHeading && (
          <>
            <p className="p01-eyebrow">PURCHASING / {pageLabel}</p>
            <h1 tabIndex={-1}>
              {session.mode === 'real' && ['P05', 'P06', 'P07', 'P08'].includes(route.screen)
                ? pageLabel
                : screenNames[route.screen]}
            </h1>
            {route.screen === 'P01' && (
              <p className="p01-subtitle">
                Monitor draft, outstanding, and received purchase orders
              </p>
            )}
            {route.screen === 'P08' && (
              <div className="p-history-heading">
                <p className="p01-subtitle">
                  {session.mode === 'real'
                    ? 'Review saved drafts, suppliers and quotation revisions.'
                    : 'Review historical orders and supplier reliability.'}
                </p>
                <button type="button" onClick={() => navigate({ screen: 'P11' })}>
                  Track deliveries →
                </button>
              </div>
            )}
            {route.screen === 'P11' && (
              <p className="p01-subtitle">
                {session.mode === 'real'
                  ? 'Follow supplier shipments, invoices and warehouse receipts.'
                  : 'Monitor supplier dispatches, delivery progress, warehouse receipts and invoices.'}
              </p>
            )}
          </>
        )}
        {route.screen !== 'P09' && !dashboardShowsMode && (
          <div className="p01-demo-notice">
            <strong>{session.mode === 'demo' ? 'DEMO MODE' : 'REAL MODE'}</strong> -{' '}
            {session.mode === 'demo'
              ? 'Fictional records and simulated browser drafts. No real approvals, purchases, or stock updates. Browser data is not shared.'
              : pilotOnly
                ? 'This screen shows saved AUREVIX records only. Demo data is never used here.'
                : 'Purchasing API integration is unavailable. No mock fallback.'}
          </div>
        )}
        {route.screen !== 'P09' &&
          session.mode === 'real' &&
          preferencesUnavailable &&
          route.screen !== 'P10Settings' && (
            <div className="p-storage-warning" role="status">
              Purchasing preferences could not be loaded. Current screen defaults are in use; open
              Settings to retry. No demo data was used.
            </div>
          )}
        {route.screen !== 'P09' && ready?.storageWarning && (
          <div className="p-storage-warning" role="alert">
            {ready.storageWarning}
          </div>
        )}
        {needsWorkspace && view.status === 'loading' && (
          <div className="p01-panel p01-load-state" role="status">
            Loading Purchasing workspace...
          </div>
        )}
        {needsWorkspace && view.status === 'error' && (
          <div className="p01-panel p01-load-state" role="alert">
            <h2>Purchasing unavailable</h2>
            <p>
              {session.mode === 'real'
                ? 'Purchasing records could not be loaded. Check your connection and retry. No demo data is used in REAL mode.'
                : 'Could not load Purchasing data. Retry to try again.'}
            </p>
            <button
              onClick={() => {
                setState({ status: 'loading', mode: session.mode })
                setAttempt((value) => value + 1)
              }}
            >
              Retry
            </button>
          </div>
        )}
        {(route.screen === 'P11' || route.screen === 'P01') && issuedOrders}
        {ready &&
          route.screen === 'P01' &&
          (session.mode === 'real' ? (
            <RealDraftDashboard
              data={ready.data}
              filters={filters}
              onFiltersChange={(next) => {
                setFilters(next)
                setSearch(next.search)
              }}
              workspace={supplierState?.workspace}
              error={supplierState?.notice}
              refresh={() => setNotificationAttempt((value) => value + 1)}
              navigate={navigate}
              service={adapter}
            />
          ) : (
            <DashboardContent
              data={ready.data}
              filters={filters}
              onFiltersChange={(next) => {
                setFilters(next)
                setSearch(next.search)
              }}
              theme={theme}
              navigate={navigate}
            />
          ))}
        {ready && route.screen === 'P03' && session.mode === 'real' && (
          <RealDraftReportsPage
            key={preferences?.defaultReportPeriodDays}
            onSearch={setSearch}
            data={ready.data}
            search={search}
            navigate={navigate}
            notify={setDialog}
            defaultReportPeriodDays={
              preferences?.defaultReportPeriodDays ?? DEFAULT_REPORT_PERIOD_DAYS
            }
            service={adapter}
          />
        )}
        {ready && route.screen === 'P08' && session.mode === 'real' && (
          <RealDraftHistoryPage
            onSearch={setSearch}
            key={routeHash(route)}
            data={ready.data}
            search={search}
            navigate={navigate}
            notify={setDialog}
            routeOrderId={route.orderId}
            routeQuotationId={route.quotationId}
            service={adapter}
          />
        )}
        {(route.screen === 'P03' || route.screen === 'P08') && issuedOrders}
        {ready && route.screen === 'P02' && session.mode === 'demo' && (
          <LowStockPage key={routeHash(route)} {...props!} />
        )}
        {route.screen === 'P02' && session.mode === 'real' && (
          <RealLowStockPage
            navigate={navigate}
            key={routeHash(route)}
            service={adapter}
            search={search}
            onReauthenticate={onLogout}
            onBack={() => navigate({ screen: 'P01' })}
          />
        )}
        {ready && route.screen === 'P03' && session.mode === 'demo' && (
          <ReportsPage key={routeHash(route)} {...props!} />
        )}
        {ready && route.screen === 'P04' && (
          <PurchaseOrderEditor key={routeHash(route)} mode={session.mode} {...props!} />
        )}
        {ready && route.screen === 'P05' && (session.mode === 'demo' || route.orderId) && (
          <OrderDetailsPage key={routeHash(route)} mode={session.mode} {...props!} />
        )}
        {ready && route.screen === 'P06' && session.mode === 'real' && (
          <RealSupplierComparisonPage key={routeHash(route)} {...props!} />
        )}
        {ready && route.screen === 'P06' && session.mode === 'demo' && (
          <SupplierComparisonPage key={routeHash(route)} {...props!} />
        )}
        {ready && route.screen === 'P07' && session.mode === 'demo' && (
          <ProposalsPage key={routeHash(route)} {...props!} />
        )}
        {session.mode === 'real' && route.screen === 'P07' && (
          <BranchRequests service={adapter} search={search} />
        )}
        {session.mode === 'real' && (route.screen === 'P07' || route.screen === 'P05') && (
          <SupplierInbox
            key={route.screen}
            session={session}
            onExpired={onExpired ?? onLogout}
            search={search}
            onSearch={setSearch}
            onDraft={(orderId) => navigate({ screen: 'P05', orderId })}
            onRelease={
              route.screen === 'P05'
                ? async () => {
                    setNotificationAttempt((value) => value + 1)
                    if (route.orderId) navigate({ screen: 'P05' })
                    await refresh()
                  }
                : undefined
            }
          />
        )}
        {route.screen === 'P10Settings' && session.mode === 'real' && (
          <>
            <AccountSections
              section={route.section ?? 'security'}
              theme={theme}
              navigate={navigate}
            />
            <RealPurchasingPreferencesPage
              onDirty={onAccountDirty}
              theme={theme}
              onThemeChange={onThemeChange}
              profile={route.section === 'profile'}
              key={routeHash(route)}
              session={session}
              service={adapter}
              onPreferencesChange={onPreferencesChange}
              onExpired={onExpired ?? onLogout}
              onPasswordChanged={onPasswordChanged ?? onLogout}
            />
          </>
        )}
        {route.screen === 'P09' && (
          <SharedPrivateChatPage
            key={`${session.mode}:${session.user.id}:${session.user.username}`}
            session={session}
            search={search}
            onReauthenticate={onLogout}
          />
        )}
        {ready && route.screen === 'P08' && session.mode === 'demo' && (
          <HistoryPage key={routeHash(route)} {...props!} />
        )}
        {ready && route.screen === 'P11' && session.mode === 'demo' && (
          <DeliveryTrackingPage
            key={routeHash(route)}
            data={ready.data}
            route={route}
            navigate={navigate}
            search={search}
            mode={session.mode}
            theme={theme}
          />
        )}
        {session.mode === 'real' && route.screen === 'P11' && (
          <RealDeliveryReceiptsPage
            key={routeHash(route)}
            getReceipts={adapter.getWarehouseReceipts}
            search={search}
            onReauthenticate={onLogout}
            onBack={() => navigate({ screen: 'P01' })}
          />
        )}
        {route.screen === 'P10Settings' && session.mode === 'demo' && (
          <AccountWorkspace
            key={route.screen}
            session={session}
            section={route.section}
            theme={theme}
            onThemeChange={onThemeChange}
            navigate={navigate}
            onDirty={onAccountDirty}
            notify={setDialog}
          />
        )}
      </main>
      {dialog && (
        <FeedbackDialog
          content={session.mode === 'real' ? { label: 'PURCHASING', ...dialog } : dialog}
          onClose={() => setDialog(null)}
        />
      )}
    </PurchasingLayout>
  )
}
