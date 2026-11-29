import { useState } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { WarehouseConfirmModal } from '../components/WarehousePopups'

const movementChartDays = [
  { day: '14 Oct', received: 145, dispatched: 108 },
  { day: '15 Oct', received: 175, dispatched: 125 },
  { day: '16 Oct', received: 160, dispatched: 142 },
  { day: '17 Oct', received: 205, dispatched: 135 },
  { day: '18 Oct', received: 192, dispatched: 162 },
  { day: '19 Oct', received: 215, dispatched: 158 },
  { day: '20 Oct', received: 208, dispatched: 185 },
]

const categoryBreakdown = [
  { label: 'Dry products', pct: 42, color: '#2563eb' },
  { label: 'Fruits & vegetables', pct: 27, color: '#0d9488' },
  { label: 'Meat & fish', pct: 18, color: '#d97706' },
  { label: 'Medicine & other', pct: 13, color: '#94a3b8' },
]

const reportDownloads = [
  { name: 'Central warehouse inventory summary', period: 'Oct 2026', type: 'Stock level', updated: '20 Oct, 10:00', status: 'Ready' },
  { name: 'Inbound & branch dispatch analysis', period: '14–20 Oct', type: 'Movement', updated: '20 Oct, 09:30', status: 'Ready' },
  { name: 'Exceptions & expiry report', period: 'Oct 2026', type: 'Exceptions', updated: '20 Oct, 08:00', status: 'Ready' },
  { name: 'Low-stock replenishment alerts', period: 'Oct 2026', type: 'Alerts', updated: '19 Oct, 18:20', status: 'Ready' },
]

export function ReportsPage() {
  const [period, setPeriod] = useState('01 Oct – 20 Oct 2026')
  const [reportType, setReportType] = useState('All report types')
  const [category, setCategory] = useState('All categories')
  const [downloadModal, setDownloadModal] = useState<string | null>(null)

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-page-header">
        <div>
          <h2>Reports</h2>
          <p>Review central warehouse stock, branch dispatches, receiving and operational performance.</p>
        </div>
        <span className="wm-context-pill">Central Warehouse • WH_001</span>
      </div>

      {/* Reporting Period Filter Bar (Figma 1029:3701) */}
      <section className="wm-card" style={{ padding: '16px 20px' }}>
        <div style={{ display: 'flex', alignItems: 'end', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
          <div className="wm-filter-grid" style={{ flex: 1, minWidth: '280px' }}>
            <div className="wm-filter-field">
              <label>REPORTING PERIOD</label>
              <select className="wm-select" value={period} onChange={(e) => setPeriod(e.target.value)}>
                <option value="01 Oct – 20 Oct 2026">01 Oct – 20 Oct 2026</option>
                <option value="01 Sep – 30 Sep 2026">01 Sep – 30 Sep 2026</option>
              </select>
            </div>
            <div className="wm-filter-field">
              <label>Report Type</label>
              <select className="wm-select" value={reportType} onChange={(e) => setReportType(e.target.value)}>
                <option value="All report types">All report types</option>
                <option value="Stock level">Stock level</option>
                <option value="Movement">Movement</option>
              </select>
            </div>
            <div className="wm-filter-field">
              <label>Category</label>
              <select className="wm-select" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="All categories">All categories</option>
                <option value="Dry products">Dry products</option>
                <option value="Dairy & Chilled">Dairy & Chilled</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              className="wm-btn wm-btn--outline"
              onClick={() => setDownloadModal('Central-Warehouse-Report.csv')}
            >
              Export CSV
            </button>
            <button
              type="button"
              className="wm-btn wm-btn--primary"
              onClick={() => setDownloadModal('Central-Warehouse-Executive.pdf')}
            >
              Export PDF
            </button>
          </div>
        </div>
      </section>

      {/* 4 KPI Cards */}
      <div className="wm-metrics-grid">
        <div className="wm-metric-card">
          <div className="wm-metric-head">
            <span className="wm-metric-title">TOTAL STOCK UNITS</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--blue">
              <WarehouseIcon name="box" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">42,860</span></div>
          <span className="wm-status-pill wm-status-pill--blue" style={{ width: 'fit-content' }}>+6.2% vs last month</span>
        </div>

        <div className="wm-metric-card">
          <div className="wm-metric-head">
            <span className="wm-metric-title">INVENTORY VALUE</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green">
              <WarehouseIcon name="kpi" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">LKR 18.65M</span></div>
          <span className="wm-status-pill wm-status-pill--approved" style={{ width: 'fit-content' }}>+5.4% vs last month</span>
        </div>

        <div className="wm-metric-card">
          <div className="wm-metric-head">
            <span className="wm-metric-title">LOW-STOCK ITEMS</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--amber">
              <WarehouseIcon name="exceptions" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">26 SKUs</span></div>
          <span className="wm-status-pill wm-status-pill--pending" style={{ width: 'fit-content' }}>8 need urgent review</span>
        </div>

        <div className="wm-metric-card">
          <div className="wm-metric-head">
            <span className="wm-metric-title">EXPIRED UNITS</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--red">
              <WarehouseIcon name="alert" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">32 units</span></div>
          <span className="wm-status-pill wm-status-pill--error" style={{ width: 'fit-content' }}>4 affected batches</span>
        </div>
      </div>

      {/* 2-Column Charts Row */}
      <div className="wm-reports-chart-grid">
        <section className="wm-card">
          <div className="wm-card-head">
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Warehouse stock movement</h3>
              <p>Supplier receipts vs. branch dispatches · last 7 reporting periods</p>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <span className="wm-status-pill wm-status-pill--approved">Received</span>
              <span className="wm-status-pill wm-status-pill--blue">Dispatched</span>
            </div>
          </div>

          <div className="wm-bars-row" style={{ height: '210px', paddingTop: '12px' }}>
            {movementChartDays.map((d) => (
              <div key={d.day} className="wm-bar-col">
                <div className="wm-bar-pair" style={{ height: '170px', gap: '4px' }}>
                  <div
                    className="wm-bar-seg"
                    style={{
                      height: `${Math.round((d.received / 230) * 165)}px`,
                      backgroundColor: '#0d9488',
                    }}
                    title={`Received: ${d.received}`}
                  />
                  <div
                    className="wm-bar-seg"
                    style={{
                      height: `${Math.round((d.dispatched / 230) * 165)}px`,
                      backgroundColor: '#2563eb',
                    }}
                    title={`Dispatched: ${d.dispatched}`}
                  />
                </div>
                <span className="wm-bar-day-label">{d.day}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="wm-card">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Stock by category</h3>
            <p>Distribution of inventory value</p>
          </div>
          <div className="wm-category-bar-list">
            {categoryBreakdown.map((cat) => (
              <div key={cat.label} className="wm-category-bar-item">
                <div className="wm-category-bar-head">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ width: '9px', height: '9px', borderRadius: '3px', backgroundColor: cat.color }} />
                    {cat.label}
                  </span>
                  <strong>{cat.pct}%</strong>
                </div>
                <div className="wm-progress-bar">
                  <div className="wm-progress-fill" style={{ width: `${cat.pct}%`, backgroundColor: cat.color }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Report Highlights */}
      <section className="wm-card">
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Report highlights</h3>
          <p>Actionable insights for Central Warehouse</p>
        </div>
        <div className="wm-metrics-grid--3 wm-metrics-grid">
          <div className="wm-inline-review-card">
            <span className="wm-td-muted">Branch fulfillment</span>
            <strong className="wm-text-primary" style={{ fontSize: '22px' }}>96.8%</strong>
            <small className="wm-td-muted">Approved branch requests dispatched on time</small>
          </div>
          <div className="wm-inline-review-card">
            <span className="wm-td-muted">Stock movement</span>
            <strong className="wm-text-green" style={{ fontSize: '22px' }}>+12.6%</strong>
            <small className="wm-td-muted">Warehouse stock throughput versus prior period</small>
          </div>
          <div className="wm-inline-review-card">
            <span className="wm-td-muted">Exception exposure</span>
            <strong className="wm-text-amber" style={{ fontSize: '22px' }}>LKR 48,600</strong>
            <small className="wm-td-muted">Estimated value of flagged damaged or near-expiry stock</small>
          </div>
        </div>
      </section>

      {/* Reports and Downloads */}
      <section className="wm-card">
        <div className="wm-card-head">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Reports and downloads</h3>
            <p>Recent report snapshots and export-ready summaries</p>
          </div>
          <button
            type="button"
            className="wm-btn wm-btn--primary wm-btn--sm"
            onClick={() => setDownloadModal('Generated-Warehouse-Snapshot.pdf')}
          >
            Generate report
          </button>
        </div>

        <div className="wm-table-wrap">
          <table className="wm-table">
            <thead>
              <tr>
                <th>REPORT NAME</th>
                <th>PERIOD</th>
                <th>TYPE</th>
                <th>LAST UPDATED</th>
                <th>STATUS</th>
                <th>ACTION</th>
              </tr>
            </thead>
            <tbody>
              {reportDownloads.map((rep) => (
                <tr key={rep.name}>
                  <td><strong>{rep.name}</strong></td>
                  <td className="wm-td-muted">{rep.period}</td>
                  <td className="wm-td-muted">{rep.type}</td>
                  <td className="wm-td-muted">{rep.updated}</td>
                  <td><span className="wm-status-pill wm-status-pill--approved">{rep.status}</span></td>
                  <td>
                    <button
                      type="button"
                      className="wm-btn wm-btn--outline wm-btn--xs"
                      onClick={() => setDownloadModal(rep.name)}
                    >
                      Download
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="wm-notice-strip">
        <WarehouseIcon name="alert" size={14} />
        <span>Warehouse report preview with illustrative data. Exports, filters and downloads require backend integration.</span>
      </div>

      {downloadModal && (
        <WarehouseConfirmModal
          title="Report Download Ready"
          description={`Generated "${downloadModal}" for Central Warehouse (WH_001).`}
          badgeText="Export Complete"
          backLabel="Done"
          onClose={() => setDownloadModal(null)}
        />
      )}
    </div>
  )
}
