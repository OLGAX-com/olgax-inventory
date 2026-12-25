import { useWarehouse } from '../../data/warehouseStore'
import { WarehouseIcon } from '../WarehouseIcons'
import type { WarehousePage } from '../../types/warehouseTypes'

export function HomeAlerts({
  onNavigate,
  realAlerts,
}: {
  onNavigate: (p: WarehousePage) => void
  realAlerts: { key: string; icon: string; title: string; meta: string; page: WarehousePage }[]
}) {
  const { isRealMode } = useWarehouse()

  return (
    <section className="wm-card" aria-label="Warehouse Alerts & Approvals">
      <div>
        <h3 style={{ fontSize: '19px', fontWeight: 600 }}>Warehouse Alerts & Approvals</h3>
        <button
          type="button"
          className="wm-link-btn"
          style={{ marginTop: '4px', fontSize: '11px' }}
          onClick={() => onNavigate('exceptions')}
        >
          View All
        </button>
      </div>

      <div className="wm-alerts-stack">
        {isRealMode ? (
          realAlerts.map((alert) => (
            <button
              key={alert.key}
              type="button"
              className="wm-alert-tile"
              onClick={() => onNavigate(alert.page)}
            >
              <img src={alert.icon} alt="" className="wm-alert-tile-icon" />
              <div className="wm-alert-tile-body">
                <strong>{alert.title}</strong>
                <small>
                  <WarehouseIcon name="clock" size={11} /> {alert.meta}
                </small>
              </div>
              <span className="wm-alert-review-tag">Review</span>
            </button>
          ))
        ) : (
          <>
            <button type="button" className="wm-alert-tile" onClick={() => onNavigate('requests')}>
              <img
                src="/figma-assets/warehouse/alert-po.svg"
                alt=""
                className="wm-alert-tile-icon"
              />
              <div className="wm-alert-tile-body">
                <strong>Purchase Order Confirmed</strong>
                <small>
                  <WarehouseIcon name="clock" size={11} /> 5 min ago
                </small>
              </div>
              <span className="wm-alert-review-tag">Review</span>
            </button>

            <button
              type="button"
              className="wm-alert-tile"
              onClick={() => onNavigate('exceptions')}
            >
              <img
                src="/figma-assets/warehouse/alert-fragile.svg"
                alt=""
                className="wm-alert-tile-icon"
              />
              <div className="wm-alert-tile-body">
                <strong>Damaged Goods Reported</strong>
                <small>
                  <WarehouseIcon name="clock" size={11} /> 18 min ago
                </small>
              </div>
              <span className="wm-alert-review-tag">Review</span>
            </button>

            <button
              type="button"
              className="wm-alert-tile"
              onClick={() => onNavigate('adjustments')}
            >
              <img
                src="/figma-assets/warehouse/alert-adj.svg"
                alt=""
                className="wm-alert-tile-icon"
              />
              <div className="wm-alert-tile-body">
                <strong>Warehouse Adjustments</strong>
                <small>
                  <WarehouseIcon name="clock" size={11} /> 45 min ago
                </small>
              </div>
              <span className="wm-alert-review-tag">Review</span>
            </button>

            <button
              type="button"
              className="wm-alert-tile"
              onClick={() => onNavigate('adjustments')}
            >
              <img
                src="/figma-assets/warehouse/alert-variance.svg"
                alt=""
                className="wm-alert-tile-icon"
              />
              <div className="wm-alert-tile-body">
                <strong>Stock Count Variances</strong>
                <small>
                  <WarehouseIcon name="clock" size={11} /> 1 h ago
                </small>
              </div>
              <span className="wm-alert-review-tag">Review</span>
            </button>
          </>
        )}
      </div>

      <button
        type="button"
        className="wm-btn wm-btn--primary wm-btn--full"
        onClick={() => onNavigate('exceptions')}
      >
        <WarehouseIcon name="arrowUpRight" size={17} />
        <span>View All Alerts</span>
      </button>
    </section>
  )
}
