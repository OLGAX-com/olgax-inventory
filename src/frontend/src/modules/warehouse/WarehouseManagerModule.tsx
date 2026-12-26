import { useState, useEffect, useCallback, useRef } from 'react'
import type { Session } from '../../services/auth'
import { scrollToTargetSection } from '../shared/navigation/sectionFocus'
import { WarehouseRealProvider } from './data/WarehouseRealProvider'
import { WarehouseProvider } from './data/warehouseDemo'
import type { WarehousePage } from './data/warehouseStore'
import { WarehouseSidebar } from './components/WarehouseSidebar'
import { WarehouseHeader } from './components/WarehouseHeader'
import { HomePage } from './pages/HomePage'
import { InventoryPage } from './pages/InventoryPage'
import { RequestsPage } from './pages/RequestsPage'
import { AdjustmentsPage } from './pages/AdjustmentsPage'
import { LocationsPage } from './pages/LocationsPage'
import { ExceptionsPage } from './pages/ExceptionsPage'
import { SopPage } from './pages/SopPage'
import { KpiPage } from './pages/KpiPage'
import { StaffPage } from './pages/StaffPage'
import { HistoryPage } from './pages/HistoryPage'
import { ReportsPage } from './pages/ReportsPage'
import { ProfilePage } from './pages/ProfilePage'
import { SettingsPage } from './pages/SettingsPage'
import { ChatPage } from './pages/ChatPage'
import './styles/warehouse-manager.css'

export type Theme = 'light' | 'dark'

export interface WarehouseManagerModuleProps {
  session?: Session | null
  theme?: Theme
  onThemeChange?: (theme: Theme) => void
  onLogout?: () => void
  onExpired?: () => void
  onPasswordChanged?: () => void
}

export function WarehouseManagerModule({
  session,
  theme: controlledTheme,
  onThemeChange,
  onLogout,
  onExpired,
  onPasswordChanged,
}: WarehouseManagerModuleProps) {
  const [internalTheme, setInternalTheme] = useState<Theme>(() => {
    if (session?.mode === 'real') return 'light'
    try {
      const saved = localStorage.getItem('aurevix-wm-theme')
      return (saved === 'dark' || saved === 'light') ? saved : 'light'
    } catch {
      return 'light'
    }
  })

  const currentTheme: Theme = controlledTheme ?? internalTheme

  const applyThemeLocal = useCallback((newTheme: Theme) => {
    if (onThemeChange) {
      onThemeChange(newTheme)
    } else {
      setInternalTheme(newTheme)
      if (session?.mode === 'real') return
      try {
        localStorage.setItem('aurevix-wm-theme', newTheme)
      } catch {
        // no-op
      }
    }
  }, [onThemeChange, session?.mode])

  // Sync to document or root dataset for styling consistency
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', currentTheme)
  }, [currentTheme])

  const [page, setPage] = useState<WarehousePage>('home')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [chatTargetId, setChatTargetId] = useState<string | undefined>(undefined)
  const [inventoryNav, setInventoryNav] = useState<{ key: number; statusFilter: string }>({
    key: 0,
    statusFilter: 'All',
  })
  const notificationOpenRef = useRef<(() => void) | null>(null)

  const username = session?.user.username ?? ''

  const handleNavigate = (
    targetPage: WarehousePage,
    options?: { section?: string; statusFilter?: string }
  ) => {
    setChatTargetId(undefined)
    if (targetPage === 'inventory') {
      if (options?.statusFilter) {
        setInventoryNav((prev) => ({ key: prev.key + 1, statusFilter: options.statusFilter! }))
      } else {
        setInventoryNav((prev) => (prev.statusFilter === 'All' ? prev : { key: prev.key + 1, statusFilter: 'All' }))
      }
    }
    setPage(targetPage)
    setMobileOpen(false)
    if (options?.section) {
      scrollToTargetSection('wm-section-', options.section)
    }
  }

  const handleNavigateToChat = (chatId: string) => {
    setChatTargetId(chatId)
    setPage('chat')
  }

  const handleLogout = () => {
    if (onLogout) {
      onLogout()
    }
  }

  if (!session || !session.user.roles.includes('WarehouseManager') ||
      (session.mode === 'real' && (!session.accessToken.trim() || session.setupStep)))
    return <p role="alert">Sign in with a Warehouse Manager account.</p>

  const shell = (
      <div className={`portal-chrome portal-chrome--${currentTheme} wm-shell wm-shell--${currentTheme}`}>
        {/* Left Navigation Sidebar */}
        <WarehouseSidebar
          activePage={page}
          onNavigate={(targetPage) => handleNavigate(targetPage)}
          onLogout={handleLogout}
          mobileOpen={mobileOpen}
          onMobileClose={() => setMobileOpen(false)}
        />

        {/* Main Workspace Area */}
        <div className="wm-workspace">
          {/* Top Header */}
          <WarehouseHeader
            username={username}
            theme={currentTheme}
            onThemeChange={applyThemeLocal}
            onLogout={handleLogout}
            onNavigate={(targetPage) => handleNavigate(targetPage)}
            notificationOpenRef={notificationOpenRef}
            mobileOpen={mobileOpen}
            onMenuClick={() => setMobileOpen(true)}
          />

          {/* Active Page View */}
          <main className="wm-main">
            {session.mode === 'demo' && <div className="wm-demo-label">Demo mode · Simulated warehouse activity</div>}
            {page === 'home' && (
              <HomePage
                onNavigate={handleNavigate}
                onOpenNotifications={() => notificationOpenRef.current?.()}
              />
            )}
            {page === 'inventory' && (
              <InventoryPage
                key={inventoryNav.key}
                initialStatusFilter={inventoryNav.statusFilter}
                onNavigate={handleNavigate}
              />
            )}
            {page === 'requests' && <RequestsPage />}
            {page === 'adjustments' && <AdjustmentsPage />}
            {page === 'locations' && <LocationsPage />}
            {page === 'exceptions' && <ExceptionsPage />}
            {page === 'sop' && <SopPage />}
            {page === 'kpi' && (
              <KpiPage
                onNavigate={setPage}
                onExpired={onExpired}
                authToken={session?.mode === 'real' ? session.accessToken : undefined}
              />
            )}
            {page === 'staff' && (
              <StaffPage onNavigateToChat={handleNavigateToChat} onNavigate={setPage} />
            )}
            {page === 'history' && <HistoryPage />}
            {page === 'reports' && <ReportsPage />}
            {page === 'profile' && <ProfilePage />}
            {page === 'settings' && (
              <SettingsPage theme={currentTheme} onThemeChange={applyThemeLocal} />
            )}
            {page === 'chat' && <ChatPage session={session} initialChatId={chatTargetId} onExpired={onExpired} />}
          </main>
        </div>
      </div>
  )

  return session.mode === 'real'
    ? <WarehouseRealProvider key={session.expiresAtUtc} session={session} onThemeSync={applyThemeLocal}
        onExpired={onExpired} onLogout={onLogout} onPasswordChanged={onPasswordChanged}>{shell}</WarehouseRealProvider>
    : <WarehouseProvider username={username}>{shell}</WarehouseProvider>
}

// Named alias export for backwards compatibility with App.tsx
export const WarehouseManagerPortal = WarehouseManagerModule

export default WarehouseManagerModule
