import { WarehouseIcon } from './WarehouseIcons'

export function WarehouseBanner() {
  return (
    <div className="wm-facility-banner">
      <div className="wm-facility-head">
        <div className="wm-facility-photo-box">
          <img
            src="/figma-assets/central-warehouse.png"
            onError={(e) => {
              // fallback if asset path differs
              const target = e.currentTarget
              target.style.display = 'none'
            }}
            alt="Central Warehouse Facility"
            className="wm-facility-img"
          />
          <div className="wm-facility-photo-fallback">🏢</div>
        </div>

        <div className="wm-facility-meta">
          <div className="wm-facility-tag-row">
            <span className="wm-facility-shield">🛡️</span>
            <span className="wm-facility-id">Warehouse ID: WH_001</span>
            <span className="wm-status-pill wm-status-pill--active">Active</span>
          </div>
          <h2 className="wm-facility-name">Central Warehouse</h2>
          <p className="wm-facility-sub">Primary Inbound, Cross-docking & High-bay Storage Hub</p>
        </div>
      </div>

      <div className="wm-facility-stats-grid">
        <div className="wm-facility-stat-col">
          <div className="wm-stat-icon-wrap">
            <WarehouseIcon name="locations" size={16} />
          </div>
          <div>
            <span className="wm-stat-label">Location</span>
            <strong className="wm-stat-value">No78/2/B, Wellawaththa, Colombo</strong>
          </div>
        </div>

        <div className="wm-facility-stat-col">
          <div className="wm-stat-icon-wrap">
            <WarehouseIcon name="phone" size={16} />
          </div>
          <div>
            <span className="wm-stat-label">Phone</span>
            <strong className="wm-stat-value">011 555 0198</strong>
          </div>
        </div>

        <div className="wm-facility-stat-col">
          <div className="wm-stat-icon-wrap">
            <WarehouseIcon name="profile" size={16} />
          </div>
          <div>
            <span className="wm-stat-label">Warehouse Manager</span>
            <strong className="wm-stat-value">Sahiru Sheyan</strong>
          </div>
        </div>

        <div className="wm-facility-stat-col">
          <div className="wm-stat-icon-wrap">
            <WarehouseIcon name="staff" size={16} />
          </div>
          <div>
            <span className="wm-stat-label">Total Staff</span>
            <strong className="wm-stat-value">30 members</strong>
          </div>
        </div>

        <div className="wm-facility-stat-col">
          <div className="wm-stat-icon-wrap">
            <WarehouseIcon name="clock" size={16} />
          </div>
          <div>
            <span className="wm-stat-label">Opening Hours</span>
            <strong className="wm-stat-value">8.00A.M – 8.00P.M</strong>
          </div>
        </div>
      </div>
    </div>
  )
}
