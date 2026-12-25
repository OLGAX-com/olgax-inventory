import { formatCount, type dashboard } from '../../services/presentation'
import type { SupplierLowStockOpportunity } from '../../types/portal'
import { LowStockOpportunityCard } from '../LowStockOpportunityCard'
import type { SupplierPage } from '../../supplierPages'
import { HomeIcon } from './HomeIcon'

type Dashboard = ReturnType<typeof dashboard>
export type HomeSummary = Pick<
  Dashboard,
  'open' | 'awaiting' | 'proposals' | 'deliveries' | 'recent' | 'pipeline'
>
type Navigate = (page: SupplierPage) => void

export function HomeMetrics({ summary }: { summary: HomeSummary }) {
  const metrics = [
    {
      title: 'OPEN PURCHASE ORDERS',
      count: summary.open,
      hint: 'Currently active orders',
      icon: 'orders',
      tone: 'blue',
    },
    {
      title: 'AWAITING RESPONSE',
      count: summary.awaiting,
      hint: 'Need your attention',
      icon: 'clipboard',
      tone: 'amber',
    },
    {
      title: 'ACTIVE PROPOSALS',
      count: summary.proposals,
      hint: 'Under negotiation',
      icon: 'proposal',
      tone: 'teal',
    },
    {
      title: 'DELIVERIES',
      count: summary.deliveries,
      hint: 'Dispatched or scheduled',
      icon: 'tracking',
      tone: 'green',
    },
  ]
  return (
    <section className="sp-figma-kpis" aria-label="Supplier metrics">
      {metrics.map((metric) => (
        <article className={`sp-figma-kpi sp-kpi-${metric.tone}`} key={metric.title}>
          <span className="sp-kpi-label">{metric.title}</span>
          <span className="sp-kpi-icon">
            <HomeIcon name={metric.icon} />
          </span>
          <strong>{formatCount(metric.count)}</strong>
          <small>{metric.hint}</small>
        </article>
      ))}
    </section>
  )
}

/** Products that Purchasing shared with this supplier because the stock is low. Real mode only. */
export function SharedRequirements({
  opportunities,
  onPrepare,
}: {
  opportunities: SupplierLowStockOpportunity[]
  onPrepare: (opportunity: SupplierLowStockOpportunity) => void
}) {
  return (
    <section
      className="sp-figma-card sp-low-stock-opportunities"
      aria-label="Shared product requirements"
    >
      <div className="sp-figma-card-heading">
        <div>
          <h2>Product requirements shared with you</h2>
          <p>Purchasing requirements selected for your Supplier account</p>
        </div>
      </div>
      {!opportunities.length && (
        <p className="sp-live-empty">No shared product requirements are available.</p>
      )}
      {opportunities.map((opportunity) => (
        <LowStockOpportunityCard
          key={opportunity.id}
          opportunity={opportunity}
          onPrepare={onPrepare}
        />
      ))}
    </section>
  )
}

export function RecentOrders({
  orders,
  onNavigate,
}: {
  orders: HomeSummary['recent']
  onNavigate: Navigate
}) {
  return (
    <section className="sp-figma-card sp-orders-card">
      <div className="sp-figma-card-heading">
        <div>
          <h2>Recent Purchase Orders</h2>
          <p>Monitor incoming orders and response statuses</p>
        </div>
        <button className="sp-view-all" onClick={() => onNavigate('orders')}>
          VIEW ALL&nbsp; →
        </button>
      </div>
      <div className="sp-figma-order-table">
        <div className="sp-order-table-header">
          <span>PURCHASE ORDER</span>
          <span>ITEMS</span>
          <span>EXPECTED</span>
          <span>STATUS</span>
        </div>
        {!orders.length && <p className="sp-live-empty">No matching orders.</p>}
        {orders.map((order) => (
          <button
            type="button"
            key={order.id}
            className="sp-figma-order-row"
            onClick={() => onNavigate('orders')}
          >
            <span>
              <strong>{order.id}</strong>
              <small>{order.desc}</small>
            </span>
            <span>
              <strong>{order.item}</strong>
              <small>{order.qty}</small>
            </span>
            <span>{order.date}</span>
            <span>
              <em className={`sp-figma-status sp-status-${order.tone}`}>{order.status}</em>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}

export function DeliveryPipeline({
  deliveries,
  onNavigate,
}: {
  deliveries: HomeSummary['pipeline']
  onNavigate: Navigate
}) {
  return (
    <section className="sp-figma-card sp-pipeline-card">
      <div className="sp-figma-card-heading">
        <div>
          <h2>Delivery Pipeline</h2>
          <p>Current dispatch and invoice activity</p>
        </div>
      </div>
      <div className="sp-pipeline-list">
        {!deliveries.length && <p className="sp-live-empty">No matching deliveries.</p>}
        {deliveries.map((delivery) => (
          <article className="sp-pipeline-entry" key={delivery.id}>
            <span className={`sp-pipeline-icon sp-kpi-${delivery.tone}`}>
              <HomeIcon name={delivery.icon} />
            </span>
            <div>
              <strong>{delivery.id}</strong>
              <small>{delivery.description}</small>
              <em className={`sp-pipeline-state sp-txt-${delivery.tone}`}>{delivery.status}</em>
            </div>
          </article>
        ))}
      </div>
      <button className="sp-track-link" onClick={() => onNavigate('tracking')}>
        View order tracking &nbsp; →
      </button>
    </section>
  )
}

const quickActions: {
  title: string
  description: string
  link: string
  tone: string
  icon: string
  target: SupplierPage
}[] = [
  {
    title: 'Review Purchase Orders',
    description: 'Respond to incoming orders',
    link: 'Open Purchase Order',
    tone: 'blue',
    icon: 'orders',
    target: 'orders',
  },
  {
    title: 'Create a Proposal',
    description: 'Suggest a new product for review',
    link: 'Open Proposal',
    tone: 'teal',
    icon: 'proposal',
    target: 'proposal',
  },
  {
    title: 'Track an Order',
    description: 'Share dispatch and tracking status',
    link: 'Open Order Tracking',
    tone: 'green',
    icon: 'tracking',
    target: 'tracking',
  },
]

export function QuickActions({ onNavigate }: { onNavigate: Navigate }) {
  return (
    <section className="sp-figma-card sp-quick-card">
      <div className="sp-figma-card-heading">
        <div>
          <h2>Quick Actions</h2>
          <p>Continue important supplier activities from one place</p>
        </div>
      </div>
      <div className="sp-figma-quick-grid">
        {quickActions.map((action) => (
          <button
            type="button"
            className="sp-quick-tile"
            key={action.title}
            onClick={() => onNavigate(action.target)}
          >
            <span className={`sp-quick-icon sp-kpi-${action.tone}`}>
              <HomeIcon name={action.icon} />
            </span>
            <span className="sp-quick-copy">
              <strong>{action.title}</strong>
              <small>{action.description}</small>
              <em className={`sp-txt-${action.tone}`}>{action.link} &nbsp; →</em>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}
