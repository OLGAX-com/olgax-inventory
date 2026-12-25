import { useState, useMemo } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse } from '../data/warehouseStore'
import { WarehouseConfirmModal } from '../components/WarehousePopups'
import { downloadWarehouseCsv } from '../utils/warehouseExport'

export function HistoryPage() {
  const { logs, adjustments, exceptions, isRealMode, requests } = useWarehouse()

  const [search, setSearch] = useState('')
  const [typeTab, setTypeTab] = useState<
    'All' | 'Stock Movements' | 'Adjustments' | 'Storage Locations' | 'Exceptions'
  >('All')
  const [branchFilter, setBranchFilter] = useState('All')
  const [staffFilter, setStaffFilter] = useState('All')
  const [since, setSince] = useState(0)
  const [range, setRange] = useState('All')
  const [downloadModal, setDownloadModal] = useState(false)

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      const mSearch =
        search === '' ||
        log.reference.toLowerCase().includes(search.toLowerCase()) ||
        log.detail.toLowerCase().includes(search.toLowerCase()) ||
        log.actor.toLowerCase().includes(search.toLowerCase()) ||
        log.location.toLowerCase().includes(search.toLowerCase())
      const mStaff = staffFilter === 'All' || log.actor === staffFilter
      const branch =
        branchFilter === 'All' ||
        requests.some(
          (request) =>
            request.branchName === branchFilter &&
            (request.id === log.reference || log.detail.includes(request.branchName)),
        )
      const withinRange = range === 'All' || (log.createdAt && Date.parse(log.createdAt) >= since)
      return mSearch && mStaff && branch && withinRange
    })
  }, [logs, search, staffFilter, branchFilter, requests, range, since])

  const movementLogs =
    isRealMode && typeTab === 'All'
      ? filteredLogs
      : filteredLogs.filter((l) => l.type === 'Receipt' || l.type === 'Dispatch')
  const relocationLogs = filteredLogs.filter((l) => l.type === 'Relocation')

  const unfiltered = !search && staffFilter === 'All' && branchFilter === 'All' && range === 'All'
  const matchesRecord = (entry: { id: string }) =>
    unfiltered || filteredLogs.some((log) => log.reference === entry.id)
  const visibleAdjustments = isRealMode
    ? adjustments.filter(matchesRecord)
    : adjustments.slice(0, 4)
  const visibleExceptions = isRealMode ? exceptions.filter(matchesRecord) : exceptions.slice(0, 4)
  const exportLogs =
    !isRealMode || typeTab === 'All'
      ? filteredLogs
      : typeTab === 'Stock Movements'
        ? movementLogs
        : typeTab === 'Storage Locations'
          ? relocationLogs
          : filteredLogs.filter(
              (log) => log.type === (typeTab === 'Adjustments' ? 'Adjustment' : 'Exception'),
            )

  const resetFilters = () => {
    setSearch('')
    setTypeTab('All')
    setBranchFilter('All')
    setStaffFilter('All')
    setRange('All')
  }

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-page-header">
        <div>
          <span className="wm-eyebrow">CENTRAL WAREHOUSE / HISTORY</span>
          <h2>Warehouse History</h2>
          <p>
            Warehouse and branch transactions, adjustments, locations and exceptions — in one view.
          </p>
        </div>
        <div className="wm-page-header-actions">
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--sm"
            onClick={() => {
              downloadWarehouseCsv(
                `warehouse-audit-history-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Timestamp', 'Type', 'Reference', 'Detail', 'Actor', 'Location'],
                exportLogs.map((l) => [
                  l.timestamp,
                  l.type,
                  l.reference,
                  l.detail,
                  l.actor,
                  l.location,
                ]),
              )
              setDownloadModal(true)
            }}
          >
            <WarehouseIcon name="download" size={14} />
            <span>Export History</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards (Figma 846:3607) */}
      <div className="wm-metrics-grid">
        <div className="wm-metric-card wm-metric-card--blue">
          <div className="wm-metric-head">
            <span className="wm-metric-title">
              {isRealMode ? 'Recent activity' : 'Total Movements'}
            </span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--blue">
              <WarehouseIcon name="history" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{isRealMode ? logs.length : '1,248'}</span>
          </div>
          <span className="wm-metric-foot">Overall logged warehouse events</span>
        </div>
        <div className="wm-metric-card wm-metric-card--green">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Received / Purchasing</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green">
              <WarehouseIcon name="truck" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">
              {isRealMode ? logs.filter((l) => l.type === 'Receipt').length : 486}
            </span>
          </div>
          <span className="wm-metric-foot">Supplier inbound receipts</span>
        </div>
        <div className="wm-metric-card wm-metric-card--blue">
          <div className="wm-metric-head">
            <span className="wm-metric-title">
              {isRealMode ? 'Dispatch activity' : 'Dispatched / Branches'}
            </span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--blue">
              <WarehouseIcon name="arrowUpRight" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">
              {isRealMode ? logs.filter((l) => l.type === 'Dispatch').length : 592}
            </span>
          </div>
          <span className="wm-metric-foot">Branch replenishment dispatches</span>
        </div>
        <div className="wm-metric-card wm-metric-card--amber">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Approved Adjustments</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--amber">
              <WarehouseIcon name="adjustments" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">
              {isRealMode ? adjustments.filter((a) => a.status === 'Approved').length : 170}
            </span>
          </div>
          <span className="wm-metric-foot">Cycle count & variance adjustments</span>
        </div>
      </div>

      {/* Select History Type Filter Card */}
      <section className="wm-card">
        <div>
          <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '10px' }}>
            Select History Type
          </h3>
          <div className="wm-pill-tabs">
            {(
              ['All', 'Stock Movements', 'Adjustments', 'Storage Locations', 'Exceptions'] as const
            ).map((tab) => (
              <button
                key={tab}
                type="button"
                className={`wm-pill-tab ${typeTab === tab ? 'active' : ''}`}
                onClick={() => setTypeTab(tab)}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="wm-filter-grid--5 wm-filter-grid">
          <div className="wm-search-wrap">
            <WarehouseIcon name="search" size={14} className="wm-search-icon" />
            <input
              type="text"
              placeholder="Search ID, product, SKU or staff"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="wm-select"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
          >
            <option value="All">Branch ▾</option>
            {Array.from(new Set(requests.map((r) => r.branchName))).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <select
            className="wm-select"
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
          >
            <option value="All">Staff ▾</option>
            {Array.from(new Set(logs.map((l) => l.actor))).map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <select
            className="wm-select"
            value={range}
            onChange={(event) => {
              setRange(event.target.value)
              setSince(Date.now() - Number.parseInt(event.target.value, 10) * 86400000)
            }}
            disabled={!isRealMode}
          >
            <option value="All">Date Range ▾</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
          </select>
          <button type="button" className="wm-btn wm-btn--tint" onClick={resetFilters}>
            Reset Filters
          </button>
        </div>
      </section>

      {/* Section 1: Stock Movement History */}
      {(typeTab === 'All' || typeTab === 'Stock Movements') && (
        <section className="wm-card">
          <div className="wm-card-head">
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 700 }}>
                {isRealMode && typeTab === 'All'
                  ? 'Recent warehouse activity'
                  : 'Stock Movement History'}
              </h3>
              <p>Incoming deliveries from Purchasing and outgoing stock to branches.</p>
            </div>
            <button
              type="button"
              className="wm-btn wm-btn--tint wm-btn--sm"
              onClick={() => setTypeTab('Stock Movements')}
            >
              View More →
            </button>
          </div>
          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Movement ID</th>
                  <th>Date & Time</th>
                  <th>Movement Type</th>
                  <th>Product / Detail</th>
                  <th>Reference</th>
                  <th>Performed By</th>
                </tr>
              </thead>
              <tbody>
                {isRealMode && movementLogs.length === 0 && (
                  <tr>
                    <td className="wm-empty-cell" colSpan={6}>
                      No activity records match this view.
                    </td>
                  </tr>
                )}
                {movementLogs.map((log) => (
                  <tr key={log.id}>
                    <td>
                      <strong>{log.id}</strong>
                    </td>
                    <td className="wm-td-muted">{log.timestamp}</td>
                    <td>
                      <span
                        className={log.type === 'Receipt' ? 'wm-text-green' : 'wm-text-red'}
                        style={{ fontWeight: 600 }}
                      >
                        {log.type}
                      </span>
                    </td>
                    <td>{log.detail}</td>
                    <td className="wm-td-muted">{log.reference}</td>
                    <td>{log.actor}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Section 2: Stock Adjustment History */}
      {(typeTab === 'All' || typeTab === 'Adjustments') && (
        <section className="wm-card">
          <div className="wm-card-head">
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Stock Adjustment History</h3>
              <p>Approved corrections and manager decisions (no direct editing).</p>
            </div>
            <button
              type="button"
              className="wm-btn wm-btn--tint wm-btn--sm"
              onClick={() => setTypeTab('Adjustments')}
            >
              View More →
            </button>
          </div>
          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Adjustment ID</th>
                  <th>Product / SKU</th>
                  <th>Quantity Change</th>
                  <th>Reason</th>
                  <th>Decision</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {isRealMode && visibleAdjustments.length === 0 && (
                  <tr>
                    <td className="wm-empty-cell" colSpan={6}>
                      No adjustments match this view.
                    </td>
                  </tr>
                )}
                {visibleAdjustments.map((adj) => (
                  <tr key={adj.id}>
                    <td>
                      <strong>{adj.id}</strong>
                    </td>
                    <td>
                      {adj.product} / {adj.sku}
                    </td>
                    <td>
                      <strong className={adj.variance < 0 ? 'wm-text-red' : 'wm-text-green'}>
                        {adj.variance > 0 ? `+${adj.variance}` : adj.variance}
                      </strong>
                    </td>
                    <td>{adj.reason}</td>
                    <td>{adj.status}</td>
                    <td className="wm-td-muted">{adj.date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Section 3: Storage Location Update History */}
      {(typeTab === 'All' || typeTab === 'Storage Locations') && (
        <section className="wm-card">
          <div className="wm-card-head">
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Storage Location Update History</h3>
              <p>Track product relocations and zone, rack or shelf changes.</p>
            </div>
            <button
              type="button"
              className="wm-btn wm-btn--tint wm-btn--sm"
              onClick={() => setTypeTab('Storage Locations')}
            >
              View More →
            </button>
          </div>
          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Location Event</th>
                  <th>Reference</th>
                  <th>Movement Detail</th>
                  <th>Updated By</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {isRealMode && relocationLogs.length === 0 && (
                  <tr>
                    <td className="wm-empty-cell" colSpan={5}>
                      No relocations match this view.
                    </td>
                  </tr>
                )}
                {relocationLogs.map((log) => (
                  <tr key={log.id}>
                    <td>
                      <strong>{log.id}</strong>
                    </td>
                    <td className="wm-td-muted">{log.reference}</td>
                    <td>{log.detail}</td>
                    <td>{log.actor}</td>
                    <td className="wm-td-muted">{log.timestamp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Section 4: Exceptions History */}
      {(typeTab === 'All' || typeTab === 'Exceptions') && (
        <section className="wm-card">
          <div className="wm-card-head">
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Exceptions History</h3>
              <p>Warehouse and branch-reported damages, expiry and transfer issues.</p>
            </div>
            <button
              type="button"
              className="wm-btn wm-btn--tint wm-btn--sm"
              onClick={() => setTypeTab('Exceptions')}
            >
              View More →
            </button>
          </div>
          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Exception ID</th>
                  <th>Issue / Product</th>
                  <th>Reported From</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {isRealMode && visibleExceptions.length === 0 && (
                  <tr>
                    <td className="wm-empty-cell" colSpan={6}>
                      No exceptions match this view.
                    </td>
                  </tr>
                )}
                {visibleExceptions.map((exc) => (
                  <tr key={exc.id}>
                    <td>
                      <strong>{exc.id}</strong>
                    </td>
                    <td>
                      {exc.type} · {exc.product}
                    </td>
                    <td className="wm-td-muted">{exc.reportedBy}</td>
                    <td>
                      <strong className={exc.severity === 'High' ? 'wm-text-red' : 'wm-text-amber'}>
                        {exc.severity}
                      </strong>
                    </td>
                    <td>{exc.status}</td>
                    <td className="wm-td-muted">{exc.reportedDate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {downloadModal && (
        <WarehouseConfirmModal
          title="Audit History Exported"
          description="The selected activity records have been exported to CSV."
          badgeText="CSV Exported"
          backLabel="Done"
          onClose={() => setDownloadModal(false)}
        />
      )}
    </div>
  )
}
