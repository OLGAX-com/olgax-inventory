import { WarehouseIcon } from './WarehouseIcons'
import { useWarehouse } from '../data/warehouseStore'

export function WarehouseBanner() {
  const { isRealMode, profile, staff } = useWarehouse()
  return (
    <section className="wm-facility-banner" aria-label="Central Warehouse information">
      <div className="wm-facility-shield" aria-hidden="true">
        <img src="/figma-assets/warehouse/banner-shield.svg" alt="" width={13} height={16} />
      </div>

      <div className="wm-facility-photo-box">
        <img
          src="/figma-assets/warehouse/central-warehouse.png"
          alt="Central Warehouse Facility"
          className="wm-facility-img"
        />
      </div>

      <div className="wm-facility-body">
        <div className="wm-facility-head-row">
          <div className="wm-facility-title-line">
            <h1 className="wm-facility-name">{profile.facility || 'Central Warehouse'}</h1>
            <span className="wm-facility-active-pill">
              {isRealMode ? 'Real mode' : 'Demo mode'}
            </span>
          </div>
          <span className="wm-facility-id">Warehouse ID: {profile.facilityCode || 'WH_001'}</span>
        </div>

        <div className="wm-facility-stats-grid">
          <div className="wm-facility-stat-col">
            <div className="wm-stat-icon-wrap">
              <WarehouseIcon name="locations" size={23} />
            </div>
            <div className="wm-stat-copy">
              <span className="wm-stat-label">Location</span>
              <span className="wm-stat-value">No78/2/B, Wellawaththa, Colombo</span>
            </div>
          </div>

          <div className="wm-facility-stat-col">
            <div className="wm-stat-icon-wrap">
              <WarehouseIcon name="phone" size={22} />
            </div>
            <div className="wm-stat-copy">
              <span className="wm-stat-label">Phone</span>
              <span className="wm-stat-value">011 555 0198</span>
            </div>
          </div>

          <div className="wm-facility-stat-col">
            <div className="wm-stat-icon-wrap">
              <WarehouseIcon name="user" size={22} />
            </div>
            <div className="wm-stat-copy">
              <span className="wm-stat-label">Warehouse Manager</span>
              <span className="wm-stat-value">
                {isRealMode ? profile.displayName || 'Warehouse Manager' : 'Sahiru Sheyan'}
              </span>
            </div>
          </div>

          <div className="wm-facility-stat-col">
            <div className="wm-stat-icon-wrap">
              <WarehouseIcon name="staff" size={22} />
            </div>
            <div className="wm-stat-copy">
              <span className="wm-stat-label">Total Staff</span>
              <span className="wm-stat-value">
                {staff.length > 0 ? `${staff.length} members` : '30 members'}
              </span>
            </div>
          </div>

          <div className="wm-facility-stat-col">
            <div className="wm-stat-icon-wrap">
              <WarehouseIcon name="clock" size={22} />
            </div>
            <div className="wm-stat-copy">
              <span className="wm-stat-label">Opening Hours</span>
              <span className="wm-stat-value">8.00A.M - 8.00P.M</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
