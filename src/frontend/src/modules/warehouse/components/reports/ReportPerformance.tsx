import { useWarehouse } from '../../data/warehouseStore'
import type { ReportFigures } from './reportFigures'

export function ReportPerformance({ figures }: { figures: ReportFigures }) {
  const { isRealMode } = useWarehouse()

  return (
    <section className="wm-card">
      <div>
        <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Report highlights</h3>
        <p>Actionable insights for Central Warehouse</p>
      </div>
      <div className="wm-metrics-grid--3 wm-metrics-grid">
        <div className="wm-inline-review-card">
          <span className="wm-td-muted">Branch fulfillment</span>
          <strong className="wm-text-primary" style={{ fontSize: '22px' }}>
            {figures.fulfillment}
          </strong>
          <small className="wm-td-muted">
            {isRealMode
              ? 'Dispatched share of eligible requests'
              : 'Approved branch requests dispatched on time'}
          </small>
        </div>
        <div className="wm-inline-review-card">
          <span className="wm-td-muted">Stock movement</span>
          <strong className="wm-text-green" style={{ fontSize: '22px' }}>
            {figures.movementChange}
          </strong>
          <small className="wm-td-muted">
            {isRealMode
              ? 'Net receipts less issues as a share of current stock'
              : 'Warehouse stock throughput versus prior period'}
          </small>
        </div>
        <div className="wm-inline-review-card">
          <span className="wm-td-muted">Exception exposure</span>
          <strong className="wm-text-amber" style={{ fontSize: '22px' }}>
            {figures.exceptionExposure}
          </strong>
          <small className="wm-td-muted">
            {isRealMode
              ? 'Recorded value of open exceptions'
              : 'Estimated value of flagged damaged or near-expiry stock'}
          </small>
        </div>
      </div>
    </section>
  )
}
