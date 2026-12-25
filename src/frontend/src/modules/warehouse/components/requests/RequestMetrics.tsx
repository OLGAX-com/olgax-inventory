import { MetricCard } from '../MetricCard'
import { useWarehouse } from '../../data/warehouseStore'

/** The eight number cards at the top of the page. */
export function RequestMetrics({ dispatchCount }: { dispatchCount: number }) {
  const { products, requests, replenishments, goodsReceipts, isRealMode } = useWarehouse()
  const pendingCount = requests.filter((request) => request.status === 'Pending').length

  return (
    <div className="wm-metrics-grid">
      <MetricCard
        tone="blue"
        title="Total Stock SKUs"
        value={isRealMode ? products.length : '442'}
        foot="Product variants recorded in the warehouse"
        image="/figma-assets/warehouse/kpi-total-skus.svg"
      />

      <MetricCard
        tone="green"
        title="In Stock"
        value={isRealMode ? products.filter((p) => p.status === 'In Stock').length : '411'}
        foot="SKUs with adequate stock"
        icon="box"
      />

      <MetricCard
        tone="amber"
        title="Low Stock"
        value={isRealMode ? products.filter((p) => p.status === 'Low Stock').length : '26'}
        foot="Below reorder threshold"
        icon="exceptions"
      />

      <MetricCard
        tone="red"
        title="Out of Stock"
        value={isRealMode ? products.filter((p) => p.stock === 0).length : '05'}
        foot="SKUs with zero available stock"
        image="/figma-assets/warehouse/kpi-out-stock.svg"
      />

      <MetricCard
        tone="blue"
        title="Branch Requests"
        value={String(isRealMode ? pendingCount : pendingCount + 10)}
        foot="Incoming requests from branches"
        icon="request"
      />

      <MetricCard
        tone="teal"
        title="Replenishment Requests"
        value={isRealMode ? replenishments.length : '30'}
        foot={isRealMode ? 'Recorded for purchasing' : 'Sent to Purchasing Manager'}
        icon="staff"
        iconTone="green"
      />

      <MetricCard
        tone="green"
        title="Received Inventory"
        value={isRealMode ? goodsReceipts.length : '05'}
        foot="Stock received via Purchasing Manager"
        icon="box"
      />

      <MetricCard
        tone="blue"
        title="Stock Sent"
        value={isRealMode ? dispatchCount : '09'}
        foot="Dispatched to branch destinations"
        icon="locations"
      />
    </div>
  )
}
