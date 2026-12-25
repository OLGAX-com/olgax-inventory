// Browser-test fixture only; not imported by the application entry.
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { PurchasingDashboard } from '../pages/PurchasingDashboard'
import { mockPurchasingService } from '../services/purchasingService'
import type { PurchasingService, Theme } from '../types/types'
import '../../../App.css'
import '../../../index.css'

let attempts = 0
const scenario = new URLSearchParams(window.location.search).get('scenario')
const service: PurchasingService = {
  async getDashboard() {
    if (scenario === 'error' && attempts++ === 0) throw new Error('Test fixture failure')
    if (scenario === 'empty') return { orders: [], suppliers: [], lowStockCandidates: [] }
    return mockPurchasingService.getDashboard()
  },
}
export function Fixture() {
  const [theme, setTheme] = useState<Theme>('light')
  return (
    <PurchasingDashboard
      session={
        scenario === 'real'
          ? {
              mode: 'real',
              accessToken: 'test-only-token',
              user: { id: 'test', username: 'fixture', roles: ['PurchasingManager'] },
            }
          : {
              mode: 'demo',
              user: { id: 'test', username: 'demo.dinuki', roles: ['PurchasingManager'] },
            }
      }
      theme={theme}
      onThemeChange={setTheme}
      onLogout={() => {}}
      service={scenario === 'real' ? undefined : service}
    />
  )
}
createRoot(document.getElementById('root')!).render(<Fixture />)
