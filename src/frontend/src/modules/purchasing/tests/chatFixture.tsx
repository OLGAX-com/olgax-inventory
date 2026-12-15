// Isolated P09 browser-test entry; never imported by the production application.
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { PrivateChatPage } from '../chat/PrivateChatPage'
import { createPrivateChatService } from '../chat/service'
import { PurchasingLayout } from '../components/PurchasingLayout'
import { PurchasingModule } from '../PurchasingModule'
import type { PrivateChatService } from '../chat/types'
import type { Session } from '../../../services/auth'
import type { Theme } from '../types/types'
import '../../../App.css'
import '../../../index.css'
import '../styles/workspace.css'

const scenario = new URLSearchParams(location.search).get('scenario')
const user = { id: 'p09-fixture', username: 'demo.dinuki', roles: ['PurchasingManager'] }
const session: Session = scenario === 'real' ? { mode: 'real', user, accessToken: 'synthetic-test-only' } : { mode: 'demo', user }
const base = createPrivateChatService({ session, storage: () => {
  if (scenario === 'storage-denied') throw new Error('Storage blocked')
  return { getItem: () => scenario === 'corrupt' ? '{broken' : null, setItem: () => {}, removeItem: () => {} }
} })
let attempts = 0
const service: PrivateChatService = {
  ...base,
  async load() {
    if (scenario === 'loading') await new Promise(resolve => setTimeout(resolve, 700))
    if (scenario === 'error' && attempts++ === 0) throw new Error('Fixture load failure')
    const snapshot = await base.load()
    return scenario === 'empty' ? { ...snapshot, conversations: [] } : snapshot
  },
  async searchContacts(query) { if (scenario === 'search-error') throw new Error('Fixture search failure'); return base.searchContacts(query) },
  async send(id, text) { if (scenario === 'send-error') throw new Error('Fixture send failure. Your text has been kept.'); return base.send(id, text) },
}
export function ChatFixture() {
  const [theme, setTheme] = useState<Theme>('light'), [search, setSearch] = useState('')
  if (scenario === 'real') return <PurchasingModule session={session} theme={theme} onThemeChange={setTheme} onLogout={() => {}} />
  return <PurchasingLayout user={user} theme={theme} onThemeChange={setTheme} onLogout={() => {}} search={search} onSearch={setSearch} screen="P09">
    <main className="p01-content p-content p-screen-P09"><p className="p01-eyebrow">PURCHASING / P09</p><h1>Private Chat</h1><p className="p01-subtitle">P09 browser test fixture</p><PrivateChatPage session={session} search={search} onSearch={setSearch} service={service} /></main>
  </PurchasingLayout>
}
createRoot(document.getElementById('root')!).render(<ChatFixture />)
