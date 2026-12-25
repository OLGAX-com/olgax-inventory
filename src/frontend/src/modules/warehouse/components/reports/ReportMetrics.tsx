import { useWarehouse } from '../../data/warehouseStore'
import type { ReportFigures } from './reportFigures'
import { WarehouseIcon } from '../WarehouseIcons'

export function ReportMetrics({
  figures,
  loadingReport,
}: {
  figures: ReportFigures
  loadingReport: boolean
}) {
  const { isRealMode } = useWarehouse()

  return (
    <div className="wm-metrics-grid">
      <div className="wm-metric-card">
        <div className="wm-metric-head">
          <span className="wm-metric-title">TOTAL STOCK UNITS</span>
          <span className="wm-metric-svg-icon wm-metric-svg-icon--blue">
            <WarehouseIcon name="box" size={22} />
          </span>
        </div>
        <div className="wm-metric-val-row">
          <span className="wm-metric-val">{figures.totalUnits}</span>
        </div>
        <span className="wm-status-pill wm-status-pill--blue" style={{ width: 'fit-content' }}>
          {isRealMode
            ? loadingReport
              ? 'Syncing PostgreSQL…'
              : 'Live warehouse total'
            : '+6.2% vs last month'}
        </span>
      </div>

      <div className="wm-metric-card">
        <div className="wm-metric-head">
          <span className="wm-metric-title">INVENTORY VALUE</span>
          <span className="wm-metric-svg-icon wm-metric-svg-icon--green">
            <WarehouseIcon name="kpi" size={22} />
          </span>
        </div>
        <div className="wm-metric-val-row">
          <span className="wm-metric-val">{figures.inventoryValue}</span>
        </div>
        <span className="wm-status-pill wm-status-pill--approved" style={{ width: 'fit-content' }}>
          {isRealMode ? 'Valued from unit stock price' : '+5.4% vs last month'}
        </span>
      </div>

      <div className="wm-metric-card">
        <div className="wm-metric-head">
          <span className="wm-metric-title">LOW-STOCK ITEMS</span>
          <span className="wm-metric-svg-icon wm-metric-svg-icon--amber">
            <WarehouseIcon name="exceptions" size={22} />
          </span>
        </div>
        <div className="wm-metric-val-row">
          <span className="wm-metric-val">{figures.lowStock}</span>
        </div>
        <span className="wm-status-pill wm-status-pill--pending" style={{ width: 'fit-content' }}>
          {figures.urgentLowStock}
        </span>
      </div>

      <div className="wm-metric-card">
        <div className="wm-metric-head">
          <span className="wm-metric-title">EXPIRED UNITS</span>
          <span className="wm-metric-svg-icon wm-metric-svg-icon--red">
            <WarehouseIcon name="alert" size={22} />
          </span>
        </div>
        <div className="wm-metric-val-row">
          <span className="wm-metric-val">{figures.expiredUnits}</span>
        </div>
        <span className="wm-status-pill wm-status-pill--error" style={{ width: 'fit-content' }}>
          {figures.expiredBatches}
        </span>
      </div>
    </div>
  )
}
