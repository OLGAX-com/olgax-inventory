// Keep this order: a later stylesheet replaces equal rules of an earlier one.
// The supplier inbox (P05 and P07) uses the two supplier files.
import '../supplier/styles/supplier-remaining-pages.css'
import '../supplier/styles/supplier-live.css'
import './styles/purchasing.css'
import './delivery/delivery.css'
import './styles/workspace.css'
import './account/account.css'
import './styles/real.css'
import './styles/chat.css'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Session } from '../../services/auth'
import { FeedbackDialog, type DialogContent } from './components/FeedbackDialog'
import { PurchasingLayout } from './components/PurchasingLayout'
import { PurchasingPageHeading } from './components/PurchasingPageHeading'
import { PurchasingNotices, WorkspaceLoadState } from './components/PurchasingPageStatus'
import { useSupplierUpdates } from './hooks/useSupplierUpdates'
import { DemoPurchasingScreens } from './pages/DemoPurchasingScreens'
import type { ScreenProps } from './pages/pageTypes'
import { RealPurchasingScreens } from './pages/RealPurchasingScreens'
import { createWorkspaceService } from './services/workspaceService'
import type {
  PurchasingPreferences,
  PurchasingRoute,
  PurchasingWorkspaceService,
  WorkspaceSnapshot,
} from './types/domain'
import type { OrderFilters, Theme } from './types/types'
import { emptyFilters } from './utils/dashboard'
import { demoNotifications, supplierNotifications } from './utils/notifications'
import {
  hasOwnHeading,
  isSearchEnabled,
  needsWorkspace,
  supplierUpdateScreens,
} from './utils/screenRules'
import { parsePurchasingRoute, routeHash } from './utils/workspace'

type LoadState = (
  { status: 'loading' } | { status: 'error' } | { status: 'ready'; snapshot: WorkspaceSnapshot }
) & { mode: Session['mode'] }

const readRoute = () => parsePurchasingRoute(location.hash)
// P10 was the address of the settings page before P10Settings. Old links must still work.
const isOldSettingsAddress = () => /^#\/purchasing\/P10(?:\?|$)/.test(location.hash)
// In REAL mode a P06 link can carry the text of a low-stock alert, which becomes the first search.
const searchFromRoute = (route: PurchasingRoute, mode: Session['mode']) =>
  route.screen === 'P06' && mode === 'real' ? (route.alertId ?? '') : ''

/** Shows the Purchasing screens (P01 to P11) for the current address. */
export function PurchasingModule({
  session,
  theme,
  onThemeChange,
  onLogout,
  onExpired = onLogout,
  onPasswordChanged = onLogout,
  service,
}: {
  session: Session
  theme: Theme
  onThemeChange: (theme: Theme) => void
  onLogout: () => void
  onExpired?: () => void
  onPasswordChanged?: () => void
  service?: PurchasingWorkspaceService
}) {
  const { mode } = session
  const workspaceService = useMemo(() => service ?? createWorkspaceService(mode), [service, mode])
  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading', mode })
  const [attempt, setAttempt] = useState(0)
  const supplierUpdates = useSupplierUpdates(session)
  const refreshSupplierUpdates = supplierUpdates.refresh
  const [route, setRoute] = useState(readRoute)
  const [search, setSearch] = useState(() => searchFromRoute(route, mode))
  const [filters, setFilters] = useState(emptyFilters)
  const [displayDensity, setDisplayDensity] = useState<'comfortable' | 'compact'>('comfortable')
  const [preferences, setPreferences] = useState<PurchasingPreferences | null>(null)
  const [preferencesUnavailable, setPreferencesUnavailable] = useState(false)
  const [dialog, setDialog] = useState<DialogContent | null>(null)
  // Refs, not state: the browser event handlers below must read the newest value.
  const hasUnsavedEdits = useRef(false)
  const currentHash = useRef(routeHash(route))

  const setDirty = useCallback((dirty: boolean) => {
    hasUnsavedEdits.current = dirty
  }, [])
  const confirmDiscard = useCallback((message: string, continueAction: () => void) => {
    setDialog({
      title: 'Unsaved changes',
      message,
      primary: {
        label: 'Discard edits',
        run: () => {
          hasUnsavedEdits.current = false
          setDialog(null)
          continueAction()
        },
      },
      secondary: { label: 'Keep editing', run: () => setDialog(null) },
    })
  }, [])

  useEffect(() => {
    let active = true
    workspaceService
      .getWorkspace()
      .then((snapshot) => {
        if (active) setLoadState({ status: 'ready', snapshot, mode })
      })
      .catch(() => {
        if (active) setLoadState({ status: 'error', mode })
      })
    return () => {
      active = false
    }
  }, [workspaceService, attempt, mode])

  useEffect(() => {
    if (mode !== 'real' || !workspaceService.getPurchasingPreferences) return
    let active = true
    workspaceService
      .getPurchasingPreferences()
      .then((result) => {
        if (!active) return
        setPreferences(result)
        setPreferencesUnavailable(false)
        setDisplayDensity(result.displayDensity)

        // The preferred first screen is used only when the address does not name a screen.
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
  }, [workspaceService, mode])

  useEffect(() => {
    const openAddress = () => {
      const next = readRoute()
      if (hasUnsavedEdits.current && routeHash(next) !== currentHash.current) {
        // The browser already changed the address. Put it back until the user decides.
        history.replaceState(null, '', currentHash.current)
        confirmDiscard('Discard these unsaved edits and leave this page?', () => {
          location.hash = routeHash(next)
        })
        return
      }
      if (isOldSettingsAddress()) history.replaceState(null, '', routeHash(next))
      if (mode === 'real' && supplierUpdateScreens.includes(next.screen)) refreshSupplierUpdates()
      currentHash.current = routeHash(next)
      setRoute(next)
      setSearch(searchFromRoute(next, mode))
      setFilters(emptyFilters)
      window.scrollTo(0, 0)
    }
    const warnBeforeClosing = (event: BeforeUnloadEvent) => {
      if (!hasUnsavedEdits.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    if (isOldSettingsAddress()) history.replaceState(null, '', currentHash.current)
    window.addEventListener('hashchange', openAddress)
    window.addEventListener('beforeunload', warnBeforeClosing)
    return () => {
      window.removeEventListener('hashchange', openAddress)
      window.removeEventListener('beforeunload', warnBeforeClosing)
    }
  }, [mode, confirmDiscard, refreshSupplierUpdates])

  // Moves the keyboard focus to the new heading, so screen readers announce the page change.
  useEffect(() => {
    if (document.querySelector('.p-dialog[open]')) return
    const heading = document.querySelector<HTMLElement>('.p01-content h1')
    if (heading) {
      heading.tabIndex = -1
      heading.focus({ preventScroll: true })
    }
  }, [route])

  const runWhenSaved = (action: () => void) => {
    if (hasUnsavedEdits.current) confirmDiscard('Discard these unsaved edits?', action)
    else action()
  }
  const navigate = (next: PurchasingRoute) =>
    runWhenSaved(() => {
      location.hash = routeHash(next)
    })
  const refreshWorkspace = async () => {
    try {
      const snapshot = await workspaceService.getWorkspace()
      setLoadState({ status: 'ready', snapshot, mode })
    } catch (error) {
      setLoadState({ status: 'error', mode })
      throw error
    }
  }
  const retryWorkspace = () => {
    setLoadState({ status: 'loading', mode })
    setAttempt((value) => value + 1)
  }
  const resetDemoData = async () => {
    try {
      const snapshot = await workspaceService.resetDemoData()
      hasUnsavedEdits.current = false
      setLoadState({ status: 'ready', snapshot, mode })
      setDialog(null)
      navigate({ screen: 'P01' })
    } catch {
      setDialog({
        kind: 'error',
        title: 'Reset unavailable',
        message: 'The service could not reset demo data.',
      })
    }
  }
  const confirmReset = () =>
    setDialog({
      title: 'Reset Purchasing demo data?',
      message:
        'This removes only Purchasing drafts and review notes in this browser. Login, theme, and other modules are preserved. This cannot be undone.',
      primary: { label: 'Reset Demo Data', run: () => void resetDemoData() },
      secondary: { label: 'Cancel', run: () => setDialog(null) },
    })
  const changeFilters = (next: OrderFilters) => {
    setFilters(next)
    setSearch(next.search)
  }
  const changePreferences = useCallback((value: PurchasingPreferences) => {
    setPreferences(value)
    setPreferencesUnavailable(false)
    setDisplayDensity(value.displayDensity)
  }, [])

  // Records loaded in one mode are never shown in the other mode.
  const status = loadState.mode === mode ? loadState.status : 'loading'
  const snapshot =
    loadState.mode === mode && loadState.status === 'ready' ? loadState.snapshot : undefined
  const data = snapshot?.data
  const isReal = mode === 'real'
  const isChat = route.screen === 'P09'
  const dashboardShowsMode = isReal && route.screen === 'P01' && !!snapshot
  const isCompact = isReal && displayDensity === 'compact'
  const screenProps: ScreenProps = {
    route,
    navigate,
    search,
    onSearch: setSearch,
    notify: setDialog,
    service: workspaceService,
    onChanged: refreshWorkspace,
    onDirty: setDirty,
  }
  const sharedScreenProps = {
    theme,
    onThemeChange,
    data,
    filters,
    onFiltersChange: changeFilters,
    screenProps,
  }
  const demoItems = data ? demoNotifications(data) : []
  const notifications = isReal ? supplierNotifications(supplierUpdates.workspace) : demoItems
  const demoNotice = data ? undefined : 'Purchasing inbox is not available yet.'
  const supplierNotice = supplierUpdates.isLoading
    ? 'Loading supplier updates…'
    : supplierUpdates.error

  return (
    <PurchasingLayout
      user={session.user}
      theme={theme}
      onThemeChange={onThemeChange}
      onLogout={() =>
        runWhenSaved(() => {
          history.replaceState(null, '', location.pathname)
          onLogout()
        })
      }
      screen={route.screen}
      searchEnabled={isSearchEnabled(route.screen, mode)}
      onNavigate={navigate}
      notificationItems={notifications.map(({ route: target, ...item }) => ({
        ...item,
        onOpen: () => navigate(target),
      }))}
      notificationNotice={isReal ? supplierNotice : demoNotice}
      onNotificationsOpen={isReal ? supplierUpdates.refresh : undefined}
      onReset={isReal ? undefined : () => runWhenSaved(confirmReset)}
      isRealMode={isReal}
      search={search}
      onSearch={(value) => changeFilters({ ...filters, search: value })}
    >
      <main
        className={`p01-content p-content p-screen-${route.screen}${isCompact ? ' p-purchasing-density-compact' : ''}`}
        data-settings-section={
          route.screen === 'P10Settings' ? (route.section ?? 'profile') : undefined
        }
      >
        {!hasOwnHeading(route.screen) && (
          <PurchasingPageHeading screen={route.screen} mode={mode} navigate={navigate} />
        )}
        {!isChat && (
          <PurchasingNotices
            mode={mode}
            showMode={!dashboardShowsMode}
            preferencesUnavailable={
              isReal && preferencesUnavailable && route.screen !== 'P10Settings'
            }
            storageWarning={snapshot?.storageWarning}
          />
        )}
        {needsWorkspace(route.screen, mode) && (
          <WorkspaceLoadState status={status} mode={mode} onRetry={retryWorkspace} />
        )}
        {session.mode === 'real' ? (
          <RealPurchasingScreens
            {...sharedScreenProps}
            session={session}
            draftsFailed={status === 'error'}
            preferences={preferences}
            onPreferencesChange={changePreferences}
            supplierUpdates={supplierUpdates}
            onLogout={onLogout}
            onExpired={onExpired}
            onPasswordChanged={onPasswordChanged}
          />
        ) : (
          <DemoPurchasingScreens {...sharedScreenProps} session={session} onLogout={onLogout} />
        )}
      </main>
      {dialog && (
        <FeedbackDialog
          content={isReal ? { label: 'PURCHASING', ...dialog } : dialog}
          onClose={() => setDialog(null)}
        />
      )}
    </PurchasingLayout>
  )
}
