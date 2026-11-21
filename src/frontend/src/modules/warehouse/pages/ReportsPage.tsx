import { useState } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse } from '../data/warehouseDemo'
import { WarehouseConfirmModal } from '../components/WarehousePopups'

export function ReportsPage() {
  const { zones } = useWarehouse()
  const [downloadModal, setDownloadModal] = useState<string | null>(null)

  const throughputDays = [
    { day: '12 Nov', inbound: 120, outbound: 95 },
    { day: '13 Nov', inbound: 180, outbound: 140 },
    { day: '14 Nov', inbound: 140, outbound: 160 },
    { day: '15 Nov', inbound: 210, outbound: 190 },
    { day: '16 Nov', inbound: 90, outbound: 110 },
    { day: '17 Nov', inbound: 240, outbound: 200 },
    { day: '18 Nov', inbound: 190, outbound: 185 },
    { day: '19 Nov', inbound: 260, outbound: 230 },
    { day: '20 Nov', inbound: 220, outbound: 210 },
  ]

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-page-header">
        <div>
          <h2>Warehouse Performance & Operations Reports</h2>
          <p>Analytical throughput metrics, space utilization rates and fulfillment accuracy.</p>
        </div>
        <div className="wm-page-header-actions">
          <button
            type="button"
            className="wm-btn wm-btn--outline"
            onClick={() => setDownloadModal('Warehouse-Executive-Summary.pdf')}
          >
            <WarehouseIcon name="download" size={16} />
            <span>Export Executive PDF</span>
          </button>
        </div>
      </div>

      {/* KPI row */}
      <div className="wm-metrics-grid">
        <div className="wm-metric-card wm-metric-card--blue">
          <span className="wm-metric-title">DAILY THROUGHPUT</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">1,420</span>
            <span className="wm-metric-trend wm-metric-trend--up">↑ 9%</span>
          </div>
          <span className="wm-metric-foot">Average units received & dispatched daily</span>
        </div>

        <div className="wm-metric-card wm-metric-card--green">
          <span className="wm-metric-title">SPACE UTILIZATION</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">75.3%</span>
            <span className="wm-metric-trend wm-metric-trend--up">↑ 4%</span>
          </div>
          <span className="wm-metric-foot">399 of 530 pallet racking positions occupied</span>
        </div>

        <div className="wm-metric-card wm-metric-card--blue">
          <span className="wm-metric-title">FULFILLMENT ACCURACY</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">99.4%</span>
          </div>
          <span className="wm-metric-foot">Zero mis-pick dispatches during shift audits</span>
        </div>

        <div className="wm-metric-card wm-metric-card--amber">
          <span className="wm-metric-title">OUT-OF-STOCK FREQUENCY</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">1.2%</span>
            <span className="wm-metric-trend wm-metric-trend--down">↓ 0.4%</span>
          </div>
          <span className="wm-metric-foot">Central catalog SKU stockout occurrences</span>
        </div>
      </div>

      {/* Throughput Bar Chart Visual */}
      <div className="wm-section-box">
        <div className="wm-section-head">
          <div>
            <h3>Inbound vs Outbound Pallet Volume (9-Day Trend)</h3>
            <p>Units processed through Central Receiving vs Branch Replenishment dispatches.</p>
          </div>
          <div className="wm-legend-row">
            <span className="wm-legend-item">
              <span className="wm-legend-box wm-legend-box--blue" />
              Inbound Pallets
            </span>
            <span className="wm-legend-item">
              <span className="wm-legend-box wm-legend-box--green" />
              Outbound Dispatches
            </span>
          </div>
        </div>

        <div className="wm-chart-container">
          <div className="wm-bars-group">
            {throughputDays.map((d) => (
              <div key={d.day} className="wm-chart-bar-column">
                <div className="wm-bar-pair">
                  <div
                    className="wm-bar wm-bar--inbound"
                    style={{ height: `${(d.inbound / 300) * 160}px` }}
                    title={`Inbound: ${d.inbound} units`}
                  />
                  <div
                    className="wm-bar wm-bar--outbound"
                    style={{ height: `${(d.outbound / 300) * 160}px` }}
                    title={`Outbound: ${d.outbound} units`}
                  />
                </div>
                <span className="wm-bar-label">{d.day}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Zone Capacity Allocation Table */}
      <div className="wm-section-box">
        <div className="wm-section-head">
          <div>
            <h3>Zone Capacity & Temperature Distribution</h3>
            <p>Occupancy ratios across 10 functional storage zones.</p>
          </div>
        </div>

        <div className="wm-table-wrap">
          <table className="wm-table">
            <thead>
              <tr>
                <th>ZONE</th>
                <th>CATEGORY</th>
                <th>PALLETS OCCUPIED</th>
                <th>CAPACITY %</th>
                <th>TARGET TEMP</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {zones.map((z) => (
                <tr key={z.id}>
                  <td>
                    <strong>{z.name}</strong>
                  </td>
                  <td>{z.category}</td>
                  <td>
                    {z.occupiedPallets} / {z.totalCapacity} pallets
                  </td>
                  <td>
                    <div className="wm-progress-table-cell">
                      <div className="wm-progress-bar wm-progress-bar--sm">
                        <div
                          className={`wm-progress-fill ${
                            z.capacityPercent >= 90
                              ? 'wm-progress-fill--red'
                              : z.capacityPercent >= 80
                              ? 'wm-progress-fill--amber'
                              : 'wm-progress-fill--blue'
                          }`}
                          style={{ width: `${z.capacityPercent}%` }}
                        />
                      </div>
                      <span>{z.capacityPercent}%</span>
                    </div>
                  </td>
                  <td>{z.temperature}</td>
                  <td>
                    <span
                      className={`wm-status-pill ${
                        z.status === 'Critical'
                          ? 'wm-status-pill--error'
                          : z.status === 'Near Capacity'
                          ? 'wm-status-pill--warning'
                          : 'wm-status-pill--active'
                      }`}
                    >
                      {z.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {downloadModal && (
        <WarehouseConfirmModal
          title="Report Export Generated"
          description={`Download ready: ${downloadModal}. Complete with throughput metrics and space allocation.`}
          badgeText="Generated"
          backLabel="Done"
          onClose={() => setDownloadModal(null)}
        />
      )}
    </div>
  )
}
