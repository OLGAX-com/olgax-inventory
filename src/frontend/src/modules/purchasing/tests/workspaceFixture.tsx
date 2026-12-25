// Isolated browser-test entry. Never imported by the production application.
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { PurchasingModule } from '../PurchasingModule'
import { createDemoWorkspaceService } from '../services/workspaceService'
import type { PurchasingWorkspaceService } from '../types/domain'
import type { Theme } from '../types/types'
import '../../../App.css'
import '../../../index.css'

const scenario = new URLSearchParams(location.search).get('scenario')
const source = createDemoWorkspaceService(() => ({
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
}))
let attempt = 0
const service: PurchasingWorkspaceService = {
  ...source,
  async getWorkspace() {
    if (scenario === 'loading') await new Promise((resolve) => setTimeout(resolve, 600))
    if (scenario === 'error' && attempt++ === 0) throw new Error('Fixture error')
    const snapshot = await source.getWorkspace()
    if (scenario === 'empty') {
      snapshot.data = {
        orders: [],
        suppliers: [],
        products: [],
        warehouses: [],
        offers: [],
        alerts: [],
        proposals: [],
        notifications: [],
        lowStockCandidates: [],
        reviewNotes: {},
      }
    }
    return snapshot
  },
}
export function Fixture() {
  const [theme, setTheme] = useState<Theme>('light')
  const user = { id: 'fixture', username: 'fixture', roles: ['PurchasingManager'] }
  return (
    <PurchasingModule
      session={
        scenario === 'real'
          ? { mode: 'real', user, accessToken: 'synthetic-test-only' }
          : { mode: 'demo', user }
      }
      theme={theme}
      onThemeChange={setTheme}
      onLogout={() => {}}
      service={scenario === 'real' ? undefined : service}
    />
  )
}
createRoot(document.getElementById('root')!).render(<Fixture />)
