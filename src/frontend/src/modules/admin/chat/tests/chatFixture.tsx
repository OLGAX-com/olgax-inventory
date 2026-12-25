// Isolated browser-test entry. Never imported by the application or production bundle.
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { DashboardLayout, type DashboardTheme } from '../../../../layouts/DashboardLayout'
import { AdminHeader, AdminSidebar } from '../../components/AdminChrome'
import { AdminPrivateChat } from '../AdminPrivateChat'
import { createAdminPrivateChatService } from '../service'
import type { AdminChatView, AdminPrivateChatService } from '../types'
import type { Session } from '../../../../services/auth'
import '../../../../App.css'
import '../../../../index.css'
import '../../styles/admin.css'
import '../../styles/access.css'

const scenario = new URLSearchParams(location.search).get('scenario')
const user = {
  id: 'demo-Admin',
  username: 'himath.kaveesha',
  roles: scenario === 'unauthorized' ? ['Supplier'] : ['Admin'],
}
const session: Session =
  scenario === 'real'
    ? { mode: 'real', user, accessToken: 'synthetic-test-only' }
    : { mode: 'demo', user }
const base = createAdminPrivateChatService(session)
let attempts = 0,
  searches = 0
const service: AdminPrivateChatService = {
  ...base,
  async load() {
    if (scenario === 'loading') await new Promise((resolve) => setTimeout(resolve, 900))
    if (scenario === 'error' && attempts++ === 0) throw new Error('Fixture load failure')
    const data = await base.load()
    return scenario === 'empty' ? { ...data, conversations: [] } : data
  },
  async searchContacts(query) {
    if (scenario === 'search-error' && searches++ === 0) throw new Error('Fixture search failure')
    // Deliberately invert response order to test stale search response isolation.
    if (scenario === 'search-race' && query === 'nimal')
      await new Promise((resolve) => setTimeout(resolve, 350))
    return base.searchContacts(query)
  },
  async send(id, text, requestId) {
    if (scenario === 'send-error') throw new Error('Fixture send failure. Your draft is retained.')
    return base.send(id, text, requestId)
  },
}
export function ChatFixture() {
  const [theme, setTheme] = useState<DashboardTheme>('light')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [view, setView] = useState<AdminChatView>({
    selectedId: 'demo-BranchStaff',
    search: '',
    drafts: {},
  })
  return (
    <DashboardLayout
      sharedChrome
      theme={theme}
      className="aurevix-admin av-admin-access av-admin-access--chat"
      contentId="admin-dashboard-content"
      onSkipToContent={() => document.getElementById('admin-dashboard-content')?.focus()}
      sidebar={
        <AdminSidebar
          mobileOpen={mobileOpen}
          onMobileClose={() => setMobileOpen(false)}
          activePage="chat"
          assetTheme={theme}
          onNavigate={() => {}}
          onLogout={() => {}}
        />
      }
      header={
        <AdminHeader
          mobileOpen={mobileOpen}
          onMenuClick={() => setMobileOpen((value) => !value)}
          user={user}
          theme={theme}
          assetTheme={theme}
          onThemeChange={setTheme}
          onLogout={() => {}}
        />
      }
    >
      <AdminPrivateChat service={service} view={view} onViewChange={setView} />
    </DashboardLayout>
  )
}
createRoot(document.getElementById('root')!).render(<ChatFixture />)
