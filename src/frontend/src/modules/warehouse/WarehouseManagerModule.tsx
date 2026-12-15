import { useState, useEffect, useCallback } from 'react'
import type { Session } from '../../services/auth'
import { warehouseService } from '../../services/api/warehouseService'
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
      try {
        localStorage.setItem('aurevix-wm-theme', newTheme)
      } catch {
        // no-op
      }
    }
  }, [onThemeChange])

  const handleThemeChange = (newTheme: Theme) => {
    applyThemeLocal(newTheme)
    if (session?.mode === 'real' && session.accessToken) {
      void warehouseService.updatePreferences(session.accessToken, { themePreference: newTheme })
    }
  }

  // Sync to document or root dataset for styling consistency
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', currentTheme)
  }, [currentTheme])

  const [page, setPage] = useState<WarehousePage>('home')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [chatTargetId, setChatTargetId] = useState<string | undefined>(undefined)

  const username = session?.user?.username || 'Sahiru Sheyan'
  const authToken = session?.mode === 'real' ? session.accessToken : undefined

  const handleNavigateToChat = (chatId: string) => {
    setChatTargetId(chatId)
    setPage('chat')
  }

  const handleLogout = () => {
    if (onLogout) {
      onLogout()
    }
  }

  return (
    <WarehouseProvider
      username={username}
      authToken={authToken}
      onThemeSync={applyThemeLocal}
      onExpired={onExpired}
      onPasswordChanged={onPasswordChanged}
    >
      <div className={`wm-shell wm-shell--${currentTheme}`}>
        {/* Left Navigation Sidebar */}
        <WarehouseSidebar
          activePage={page}
          onNavigate={(targetPage) => {
            setPage(targetPage)
            setMobileOpen(false)
          }}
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
            onThemeChange={handleThemeChange}
            onLogout={handleLogout}
            onNavigate={(targetPage) => {
              setPage(targetPage)
              setMobileOpen(false)
            }}
            onMenuClick={() => setMobileOpen(true)}
          />

          {/* Active Page View */}
          <main className="wm-main">
            {page === 'home' && <HomePage onNavigate={setPage} />}
            {page === 'inventory' && <InventoryPage onNavigate={setPage} />}
            {page === 'requests' && <RequestsPage />}
            {page === 'adjustments' && <AdjustmentsPage />}
            {page === 'locations' && <LocationsPage />}
            {page === 'exceptions' && <ExceptionsPage />}
            {page === 'sop' && <SopPage />}
            {page === 'kpi' && (
              <KpiPage
                onNavigate={setPage}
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
              <SettingsPage theme={currentTheme} onThemeChange={handleThemeChange} />
            )}
            {page === 'chat' && <ChatPage initialChatId={chatTargetId} />}
          </main>
        </div>
      </div>
    </WarehouseProvider>
  )
}

// Named alias export for backwards compatibility with App.tsx
export const WarehouseManagerPortal = WarehouseManagerModule

export default WarehouseManagerModule
