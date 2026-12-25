import { useWarehouse } from '../../data/warehouseStore'
import type { StorageZone, WarehousePage } from '../../types/warehouseTypes'

export function HomeMetrics({
  onNavigate,
  selectedZone,
  totalSkusDisplay,
  lowStockDisplay,
  outOfStockDisplay,
  pendingRequestsDisplay,
}: {
  onNavigate: (p: WarehousePage) => void
  selectedZone: StorageZone | null | undefined
  totalSkusDisplay: number
  lowStockDisplay: number
  outOfStockDisplay: number
  pendingRequestsDisplay: number
}) {
  const { isRealMode } = useWarehouse()

  return (
    <div className="wm-metrics-grid">
      <button
        type="button"
        className="wm-metric-card wm-home-kpi wm-metric-card--blue wm-metric-card--clickable"
        onClick={() => onNavigate('inventory')}
      >
        <div className="wm-metric-head">
          <span className="wm-metric-title">
            {selectedZone ? `${selectedZone.name.split('·')[0].trim()} SKUs` : 'Total Stock SKUs'}
          </span>
          <img
            src="/figma-assets/warehouse/kpi-total-skus.svg"
            alt=""
            className="wm-metric-figma-icon"
          />
        </div>
        <div className="wm-metric-val-row">
          <span className="wm-metric-val">{totalSkusDisplay}</span>
          {!isRealMode && (
            <div className="wm-metric-trend-block">
              <span className="wm-metric-trend-pct wm-metric-trend-pct--good">↑ 11%</span>
              <span className="wm-metric-trend-sub">vs last month</span>
            </div>
          )}
        </div>
        <span className="wm-metric-foot">
          {selectedZone ? `Active items in ${selectedZone.category}` : 'Product variants in stock'}
        </span>
      </button>

      <button
        type="button"
        className="wm-metric-card wm-home-kpi wm-metric-card--amber wm-metric-card--clickable"
        onClick={() => onNavigate('inventory')}
      >
        <div className="wm-metric-head">
          <span className="wm-metric-title">
            {selectedZone
              ? `${selectedZone.name.split('·')[0].trim()} LOW STOCK`
              : 'LOW STOCK ITEMS'}
          </span>
          <img
            src="/figma-assets/warehouse/kpi-low-stock.svg"
            alt=""
            className="wm-metric-figma-icon"
          />
        </div>
        <div className="wm-metric-val-row">
          <span className="wm-metric-val">{String(lowStockDisplay)}</span>
          {!isRealMode && (
            <div className="wm-metric-trend-block">
              <span className="wm-metric-trend-pct wm-metric-trend-pct--bad">↑ 8%</span>
              <span className="wm-metric-trend-sub">vs last month</span>
            </div>
          )}
        </div>
        <span className="wm-metric-foot">
          {selectedZone
            ? `Below reorder threshold in ${selectedZone.name.split('·')[0].trim()}`
            : 'Below reorder level'}
        </span>
      </button>

      <button
        type="button"
        className="wm-metric-card wm-home-kpi wm-metric-card--red wm-metric-card--clickable"
        onClick={() => onNavigate('inventory')}
      >
        <div className="wm-metric-head">
          <span className="wm-metric-title">
            {selectedZone
              ? `${selectedZone.name.split('·')[0].trim()} Out of Stock`
              : 'Out of stock'}
          </span>
          <img
            src="/figma-assets/warehouse/kpi-out-stock.svg"
            alt=""
            className="wm-metric-figma-icon"
          />
        </div>
        <div className="wm-metric-val-row">
          <span className="wm-metric-val">{String(outOfStockDisplay).padStart(2, '0')}</span>
          {!isRealMode && (
            <div className="wm-metric-trend-block">
              <span className="wm-metric-trend-pct wm-metric-trend-pct--good">↓ 7%</span>
              <span className="wm-metric-trend-sub">vs last month</span>
            </div>
          )}
        </div>
        <span className="wm-metric-foot">
          {selectedZone
            ? `Zero inventory in ${selectedZone.category}`
            : 'Product variants in stock'}
        </span>
      </button>

      <button
        type="button"
        className="wm-metric-card wm-home-kpi wm-metric-card--purple wm-metric-card--clickable"
        onClick={() => onNavigate('requests')}
      >
        <div className="wm-metric-head">
          <span className="wm-metric-title">
            {selectedZone
              ? `${selectedZone.name.split('·')[0].trim()} Orders`
              : 'Pending Branch Requests'}
          </span>
          <img
            src="/figma-assets/warehouse/kpi-pending-req.svg"
            alt=""
            className="wm-metric-figma-icon"
          />
        </div>
        <div className="wm-metric-val-row">
          <span className="wm-metric-val">{String(pendingRequestsDisplay).padStart(2, '0')}</span>
          {!isRealMode && (
            <div className="wm-metric-trend-block">
              <span className="wm-metric-trend-pct wm-metric-trend-pct--good">↓ 12%</span>
              <span className="wm-metric-trend-sub">vs last month</span>
            </div>
          )}
        </div>
        <span className="wm-metric-foot">
          {selectedZone
            ? `Orders awaiting ${selectedZone.name.split('·')[0].trim()} picking`
            : 'Awaiting warehouse dispatch'}
        </span>
      </button>
    </div>
  )
}
