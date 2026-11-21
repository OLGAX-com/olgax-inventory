import { useState } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse, type StorageZone } from '../data/warehouseDemo'
import { AllZonesModal } from '../components/WarehousePopups'

export function LocationsPage() {
  const { zones, products } = useWarehouse()

  const [allZonesOpen, setAllZonesOpen] = useState(false)
  const [selectedZone, setSelectedZone] = useState<StorageZone | null>(null)

  const totalCapacity = zones.reduce((acc, z) => acc + z.totalCapacity, 0)
  const totalOccupied = zones.reduce((acc, z) => acc + z.occupiedPallets, 0)
  const avgUtilization = Math.round((totalOccupied / totalCapacity) * 100)

  // Products inside selected zone
  const zoneProducts = selectedZone
    ? products.filter((p) => p.zone.toLowerCase().includes(selectedZone.name.toLowerCase().split('·')[0].trim()))
    : []

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-page-header">
        <div>
          <h2>Storage Locations & Zone Capacity</h2>
          <p>Multi-temperature warehouse zones, high-bay aisles and pallet utilization across WH_001.</p>
        </div>
        <div className="wm-page-header-actions">
          <button
            type="button"
            className="wm-btn wm-btn--primary"
            onClick={() => setAllZonesOpen(true)}
          >
            <WarehouseIcon name="locations" size={16} />
            <span>Open All 10 Zones Popout (Figma)</span>
          </button>
        </div>
      </div>

      {/* KPI row */}
      <div className="wm-metrics-grid">
        <div className="wm-metric-card wm-metric-card--blue">
          <span className="wm-metric-title">TOTAL PALLET CAPACITY</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{totalCapacity}</span>
          </div>
          <span className="wm-metric-foot">Constructed heavy racking positions</span>
        </div>

        <div className="wm-metric-card wm-metric-card--green">
          <span className="wm-metric-title">OCCUPIED PALLETS</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{totalOccupied}</span>
          </div>
          <span className="wm-metric-foot">Current pallet inventory loaded</span>
        </div>

        <div className="wm-metric-card wm-metric-card--amber">
          <span className="wm-metric-title">AVERAGE UTILIZATION</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{avgUtilization}%</span>
          </div>
          <span className="wm-metric-foot">Optimal facility target: 80–85%</span>
        </div>
      </div>

      {/* 10 Zones Cards Grid */}
      <div className="wm-zones-grid">
        {zones.map((zone) => (
          <div key={zone.id} className="wm-zone-card">
            <div className="wm-zone-card-head">
              <div>
                <strong>{zone.name}</strong>
                <small>{zone.category}</small>
              </div>
              <span
                className={`wm-status-pill ${
                  zone.status === 'Critical'
                    ? 'wm-status-pill--error'
                    : zone.status === 'Near Capacity'
                    ? 'wm-status-pill--warning'
                    : 'wm-status-pill--active'
                }`}
              >
                {zone.status}
              </span>
            </div>

            <div className="wm-zone-progress-wrap">
              <div className="wm-zone-progress-labels">
                <span>Space Utilization</span>
                <strong>
                  {zone.occupiedPallets} / {zone.totalCapacity} pallets ({zone.capacityPercent}%)
                </strong>
              </div>
              <div className="wm-progress-bar">
                <div
                  className={`wm-progress-fill ${
                    zone.capacityPercent >= 90
                      ? 'wm-progress-fill--red'
                      : zone.capacityPercent >= 80
                      ? 'wm-progress-fill--amber'
                      : 'wm-progress-fill--blue'
                  }`}
                  style={{ width: `${zone.capacityPercent}%` }}
                />
              </div>
            </div>

            <div className="wm-zone-meta-grid">
              <div>
                <span>Aisles:</span>
                <strong>{zone.aisles}</strong>
              </div>
              <div>
                <span>Temperature:</span>
                <strong>{zone.temperature}</strong>
              </div>
              <div>
                <span>Assigned Staff:</span>
                <strong>{zone.assignedStaff}</strong>
              </div>
            </div>

            <p className="wm-zone-desc">{zone.description}</p>

            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm wm-mt-2"
              onClick={() => setSelectedZone(zone)}
            >
              Inspect Stored SKUs ({zone.code}) →
            </button>
          </div>
        ))}
      </div>

      {/* Zone Stored SKUs Drawer */}
      {selectedZone && (
        <div
          className="wm-drawer-backdrop wm-fade-in"
          role="presentation"
          onClick={() => setSelectedZone(null)}
        >
          <aside
            className="wm-drawer wm-slide-in"
            role="dialog"
            aria-label="Zone Details"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="wm-drawer-header">
              <div>
                <span className="wm-sku-badge">{selectedZone.code}</span>
                <h3>{selectedZone.name}</h3>
                <small>{selectedZone.category} · {selectedZone.temperature}</small>
              </div>
              <button
                type="button"
                className="wm-modal-close"
                onClick={() => setSelectedZone(null)}
                aria-label="Close drawer"
              >
                ×
              </button>
            </div>

            <div className="wm-drawer-body">
              <div className="wm-drawer-stat-box">
                <span>Occupied Capacity</span>
                <strong>
                  {selectedZone.occupiedPallets} / {selectedZone.totalCapacity}
                </strong>
                <small>{selectedZone.capacityPercent}% Full · {selectedZone.aisles}</small>
              </div>

              <div className="wm-drawer-card">
                <h4>Assigned Shift Workers</h4>
                <p>{selectedZone.assignedStaff}</p>
              </div>

              <div className="wm-drawer-card">
                <h4>Items Stored in {selectedZone.code}</h4>
                {zoneProducts.length === 0 ? (
                  <p className="wm-td-muted">No low stock items currently mapped to this zone.</p>
                ) : (
                  <div className="wm-req-items-list">
                    {zoneProducts.map((p) => (
                      <div key={p.sku} className="wm-req-item-row">
                        <div>
                          <span className="wm-sku-badge">{p.sku}</span>
                          <strong>{p.name}</strong>
                          <small className="wm-d-block wm-td-muted">{p.bin}</small>
                        </div>
                        <strong>{p.stock} units</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Popups */}
      {allZonesOpen && <AllZonesModal onClose={() => setAllZonesOpen(false)} />}
    </div>
  )
}
