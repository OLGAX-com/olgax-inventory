// Isolated browser fixture; never imported by production.
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { PurchasingLayout } from '../components/PurchasingLayout'
import { DeliveryTrackingPage } from '../delivery/DeliveryTrackingPage'
import { workspaceData } from '../data/mocks/workspaceData'
import { createDeliveryService } from '../delivery/service'
import type { Theme } from '../types/types'
import type { DeliveryTrackingService } from '../delivery/types'
import '../styles/purchasing.css'
import '../styles/workspace.css'
import '../../../App.css'

const scenario = new URLSearchParams(location.search).get('scenario')
let attempts = 0
const trackingService: DeliveryTrackingService = {
  async getDeliveries(data) {
    if (scenario === 'loading') await new Promise((resolve) => setTimeout(resolve, 900))
    if (scenario === 'error' && attempts++ === 0) throw new Error('Test error')
    return scenario === 'empty'
      ? []
      : createDeliveryService(scenario === 'real' ? 'real' : 'demo').getDeliveries(data)
  },
}
export function DeliveryFixture() {
  const [theme, setTheme] = useState<Theme>('light')
  return (
    <PurchasingLayout
      user={{ id: 'fixture-buyer', username: 'Fictional Buyer', roles: ['PurchasingManager'] }}
      theme={theme}
      onThemeChange={setTheme}
      onLogout={() => {}}
      search=""
      onSearch={() => {}}
      screen="P11"
    >
      <main className="p01-content p-screen-P11">
        <h1>Order Delivery Tracking</h1>
        <DeliveryTrackingPage
          mode={scenario === 'real' ? 'real' : 'demo'}
          theme={theme}
          data={workspaceData}
          route={{ screen: 'P11' }}
          search=""
          navigate={() => {}}
          trackingService={trackingService}
        />
      </main>
    </PurchasingLayout>
  )
}
createRoot(document.getElementById('root')!).render(<DeliveryFixture />)
