import { HomeIcon } from '../components/home/HomeIcon'
import {
  DeliveryPipeline,
  HomeMetrics,
  QuickActions,
  RecentOrders,
  SharedRequirements,
  type HomeSummary,
} from '../components/home/HomePanels'
import { sampleHome } from '../data/demo/home'
import type { dashboard } from '../services/presentation'
import type { SupplierPage } from '../supplierPages'
import type { SupplierLowStockOpportunity } from '../types/portal'

/** "live" is the summary of the real workspace. Without it the page shows the sample summary. */
export function SupplierHome({
  live,
  company,
  onNavigate,
  onPrepareProposal,
}: {
  live?: ReturnType<typeof dashboard>
  company: string
  onNavigate: (page: SupplierPage) => void
  onPrepareProposal: (opportunity: SupplierLowStockOpportunity) => void
}) {
  const summary: HomeSummary = live ?? sampleHome
  const priority = !live
    ? 'Your next priority: respond to 3 purchase orders awaiting confirmation.'
    : live.awaiting
      ? 'Purchase orders awaiting your reply: ' + live.awaiting
      : 'No purchase orders are awaiting your reply.'
  return (
    <>
      <div className="sp-figma-demo">{company}</div>
      <section className="sp-focus" aria-label="Priority alert">
        <span className="sp-focus-rail" />
        <span className="sp-focus-icon">
          <HomeIcon name="orders" size={24} />
        </span>
        <div>
          <strong>{priority}</strong>
          <p>Review new orders and update delivery progress before the next dispatch.</p>
        </div>
      </section>
      <HomeMetrics summary={summary} />
      {live && (
        <SharedRequirements opportunities={live.opportunities} onPrepare={onPrepareProposal} />
      )}
      <div className="sp-figma-middle">
        <RecentOrders orders={summary.recent} onNavigate={onNavigate} />
        <DeliveryPipeline deliveries={summary.pipeline} onNavigate={onNavigate} />
      </div>
      <QuickActions onNavigate={onNavigate} />
    </>
  )
}
