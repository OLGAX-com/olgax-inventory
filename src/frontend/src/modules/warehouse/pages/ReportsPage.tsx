import { useEffect, useState } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { WarehouseConfirmModal } from '../components/WarehousePopups'
import { useWarehouse } from '../data/warehouseStore'
import type { WarehouseReportsApi } from '../../../services/api/warehouseService'
import { downloadWarehouseCsv, openPrintableWarehouseReport } from '../utils/warehouseExport'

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
  const { isRealMode, fetchReports, products, zones } = useWarehouse()
  const [period, setPeriod] = useState(isRealMode ? 'Last 30 days' : '01 Oct – 20 Oct 2026')
  const [reportType, setReportType] = useState('All report types')
  const [category, setCategory] = useState('All categories')
  const [realReport, setRealReport] = useState<WarehouseReportsApi | null>(null)
  const reportKey = `${period}|${reportType}|${category}`
  const [resolvedKey, setResolvedKey] = useState('')
  const loadingReport = isRealMode && resolvedKey !== reportKey
  const [downloadModal, setDownloadModal] = useState<string | null>(null)

  useEffect(() => {
    if (!isRealMode) return
    let active = true
    void fetchReports({ period, reportType, category })
      .then((data) => {
        if (!active) return
        if (data) setRealReport(data)
        setResolvedKey(reportKey)
      })
      .catch(() => {
        if (active) setResolvedKey(reportKey)
      })
    return () => {
      active = false
    }
  }, [isRealMode, period, reportType, category, reportKey, fetchReports])

  const categoryOptions = isRealMode
    ? ['All categories', ...Array.from(new Set(zones.map((z) => z.category).filter(Boolean)))]
    : ['All categories', 'Dry products', 'Dairy & Chilled']

  const displayMovement = isRealMode && realReport ? realReport.movementSeries : movementChartDays
  const displayCategories = isRealMode && realReport ? realReport.categoryBreakdown : categoryBreakdown
  const displaySnapshots = isRealMode && realReport ? realReport.snapshots : reportDownloads

  const totalUnitsText = isRealMode && realReport ? realReport.totalStockUnits.toLocaleString() : '42,860'
  const inventoryValText = isRealMode && realReport
    ? realReport.inventoryValueLkr >= 1_000_000
      ? `LKR ${(realReport.inventoryValueLkr / 1_000_000).toFixed(2)}M`
      : `LKR ${realReport.inventoryValueLkr.toLocaleString()}`
    : 'LKR 18.65M'
  const lowStockText = isRealMode && realReport ? `${realReport.lowStockCount} SKUs` : '26 SKUs'
  const urgentLowText = isRealMode && realReport ? `${realReport.urgentLowStockCount} need urgent review` : '8 need urgent review'
  const expiredUnitsText = isRealMode && realReport ? `${realReport.expiredUnits} units` : '32 units'
  const expiredBatchText = isRealMode && realReport ? `${realReport.affectedExpiredBatches} affected batches` : '4 affected batches'
  const fulfillmentText = isRealMode && realReport ? `${realReport.branchFulfillmentPct.toFixed(1)}%` : '96.8%'
  const movementDeltaText = isRealMode && realReport
    ? `${realReport.stockMovementDeltaPct >= 0 ? '+' : ''}${realReport.stockMovementDeltaPct.toFixed(1)}%`
    : '+12.6%'
  const exposureText = isRealMode && realReport ? `LKR ${realReport.exceptionExposureLkr.toLocaleString()}` : 'LKR 48,600'

  const maxBarValue = Math.max(230, ...displayMovement.flatMap((d) => [d.received, d.dispatched]))

  const handleExportCsv = (filename: string) => {
    downloadWarehouseCsv(
      filename,
      ['SKU', 'Product', 'Category', 'Zone', 'Rack', 'Bin', 'Stock Qty', 'Reorder Level', 'Unit Price', 'Status'],
      products.map((p) => [p.sku, p.name, p.category, p.zone, p.rack, p.bin, p.stock, p.reorder, p.unitPrice, p.status])
    )
    setDownloadModal(filename)
  }

  const handleExportPdf = (titleLabel: string) => {
    openPrintableWarehouseReport({
      title: `Central Warehouse Report — ${titleLabel}`,
      subtitle: `Period: ${period} · Filter: ${reportType} · Category: ${category}`,
      metrics: [
        { label: 'Total Stock Units', value: totalUnitsText },
        { label: 'Inventory Value', value: inventoryValText },
        { label: 'Low-Stock SKUs', value: lowStockText },
        { label: 'Expired Units', value: expiredUnitsText },
      ],
      headers: ['SKU', 'Product', 'Category', 'Zone', 'Stock Qty', 'Reorder Level', 'Status'],
      rows: products.map((p) => [p.sku, p.name, p.category, p.zone, p.stock, p.reorder, p.status]),
    })
    setDownloadModal(titleLabel)
  }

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
                {isRealMode ? (
                  <>
                    <option value="Last 30 days">Last 30 days</option>
                    <option value="Last 7 days">Last 7 days</option>
                  </>
                ) : (
                  <>
                    <option value="01 Oct – 20 Oct 2026">01 Oct – 20 Oct 2026</option>
                    <option value="01 Sep – 30 Sep 2026">01 Sep – 30 Sep 2026</option>
                  </>
                )}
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
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              className="wm-btn wm-btn--outline"
              onClick={() => handleExportCsv('Central-Warehouse-Report.csv')}
            >
              Export CSV
            </button>
            <button
              type="button"
              className="wm-btn wm-btn--primary"
              onClick={() => handleExportPdf('Central-Warehouse-Executive.pdf')}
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
          <div className="wm-metric-val-row"><span className="wm-metric-val">{totalUnitsText}</span></div>
          <span className="wm-status-pill wm-status-pill--blue" style={{ width: 'fit-content' }}>
            {isRealMode ? (loadingReport ? 'Syncing PostgreSQL…' : 'Live warehouse total') : '+6.2% vs last month'}
          </span>
        </div>

        <div className="wm-metric-card">
          <div className="wm-metric-head">
            <span className="wm-metric-title">INVENTORY VALUE</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green">
              <WarehouseIcon name="kpi" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{inventoryValText}</span></div>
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
          <div className="wm-metric-val-row"><span className="wm-metric-val">{lowStockText}</span></div>
          <span className="wm-status-pill wm-status-pill--pending" style={{ width: 'fit-content' }}>{urgentLowText}</span>
        </div>

        <div className="wm-metric-card">
          <div className="wm-metric-head">
            <span className="wm-metric-title">EXPIRED UNITS</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--red">
              <WarehouseIcon name="alert" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{expiredUnitsText}</span></div>
          <span className="wm-status-pill wm-status-pill--error" style={{ width: 'fit-content' }}>{expiredBatchText}</span>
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
            {displayMovement.map((d) => (
              <div key={d.day} className="wm-bar-col">
                <div className="wm-bar-pair" style={{ height: '170px', gap: '4px' }}>
                  <div
                    className="wm-bar-seg"
                    style={{
                      height: `${Math.max(d.received > 0 ? 8 : 0, Math.round((d.received / maxBarValue) * 165))}px`,
                      backgroundColor: '#0d9488',
                    }}
                    title={`Received: ${d.received}`}
                  />
                  <div
                    className="wm-bar-seg"
                    style={{
                      height: `${Math.max(d.dispatched > 0 ? 8 : 0, Math.round((d.dispatched / maxBarValue) * 165))}px`,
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
            {displayCategories.map((cat) => (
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
            <strong className="wm-text-primary" style={{ fontSize: '22px' }}>{fulfillmentText}</strong>
            <small className="wm-td-muted">Approved branch requests dispatched on time</small>
          </div>
          <div className="wm-inline-review-card">
            <span className="wm-td-muted">Stock movement</span>
            <strong className="wm-text-green" style={{ fontSize: '22px' }}>{movementDeltaText}</strong>
            <small className="wm-td-muted">Warehouse stock throughput versus prior period</small>
          </div>
          <div className="wm-inline-review-card">
            <span className="wm-td-muted">Exception exposure</span>
            <strong className="wm-text-amber" style={{ fontSize: '22px' }}>{exposureText}</strong>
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
            onClick={() => handleExportPdf('Generated-Warehouse-Snapshot.pdf')}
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
              {displaySnapshots.map((rep) => (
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
                      onClick={() => handleExportCsv(`${rep.name.toLowerCase().replace(/\s+/g, '-')}.csv`)}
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

      {!isRealMode && (
        <div className="wm-notice-strip">
          <WarehouseIcon name="alert" size={14} />
          <span>Warehouse report preview with illustrative data. Sign in with Real Mode to load live PostgreSQL analytics.</span>
        </div>
      )}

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
