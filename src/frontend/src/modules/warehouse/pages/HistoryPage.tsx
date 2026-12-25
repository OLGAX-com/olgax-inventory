import { useCallback, useState, useMemo } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse, type WarehouseAuditLog } from '../data/warehouseStore'
import { WarehouseConfirmModal } from '../components/WarehousePopups'
import { downloadWarehouseCsv } from '../utils/warehouseExport'
import { formatWarehouseLocalDateTime } from '../data/expiryRulesAndSpecs'
import { buildDamagedProductsRegister } from '../data/adjustmentRegisters'

type HistoryTab =
  | 'All'
  | 'Stock Movements'
  | 'Stock Corrections'
  | 'Damaged Products'
  | 'Storage Locations'
  | 'Exceptions'

function HistoryPaginationBar({
  total,
  page,
  rowsPerPage,
  label,
  onPageChange,
  onRowsPerPageChange,
}: {
  total: number
  page: number
  rowsPerPage: number
  label: string
  onPageChange: (next: number) => void
  onRowsPerPageChange: (next: number) => void
}) {
  const totalPages = Math.max(1, Math.ceil(total / rowsPerPage))
  const safePage = Math.min(page, totalPages)
  return (
    <div className="wm-pagination-bar">
      <span>
        Showing {total === 0 ? 0 : (safePage - 1) * rowsPerPage + 1}–
        {Math.min(safePage * rowsPerPage, total)} of {total} {label}
      </span>
      <div className="wm-pagination-controls">
        <span>Rows per page</span>
        <select
          className="wm-select"
          style={{ width: '64px', height: '30px' }}
          value={rowsPerPage}
          onChange={(e) => onRowsPerPageChange(Number(e.target.value))}
        >
          <option value={4}>4</option>
          <option value={8}>8</option>
          <option value={12}>12</option>
          <option value={20}>20</option>
        </select>
        <button
          type="button"
          className="wm-btn wm-btn--outline wm-btn--sm"
          disabled={safePage <= 1}
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
        >
          Previous
        </button>
        <span className="wm-page-num">{safePage}</span>
        <span>of {totalPages}</span>
        <button
          type="button"
          className="wm-btn wm-btn--outline wm-btn--sm"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
        >
          Next
        </button>
      </div>
    </div>
  )
}

export function HistoryPage() {
  const { logs, adjustments, exceptions, products, isRealMode, staff, profile, username } = useWarehouse()

  const [search, setSearch] = useState('')
  const [typeTab, setTypeTab] = useState<HistoryTab>('All')
  const [since, setSince] = useState(0)
  const [range, setRange] = useState('All')

  const [activityRowsPerPage, setActivityRowsPerPage] = useState(4)
  const [activityPage, setActivityPage] = useState(1)
  const [correctionRowsPerPage, setCorrectionRowsPerPage] = useState(4)
  const [correctionPage, setCorrectionPage] = useState(1)
  const [damagedRowsPerPage, setDamagedRowsPerPage] = useState(4)
  const [damagedPage, setDamagedPage] = useState(1)
  const [locationRowsPerPage, setLocationRowsPerPage] = useState(4)
  const [locationPage, setLocationPage] = useState(1)
  const [exceptionRowsPerPage, setExceptionRowsPerPage] = useState(4)
  const [exceptionPage, setExceptionPage] = useState(1)
  const [downloadModal, setDownloadModal] = useState(false)

  const resolveDisplayByIdentifier = useCallback((rawActor?: string, preferredName?: string): string => {
    const raw = (rawActor || '').trim()
    if (preferredName && preferredName.trim() && preferredName.trim().toLowerCase() !== raw.toLowerCase()) {
      return preferredName.trim()
    }
    const key = raw.toLowerCase()
    if (key && username && key === username.trim().toLowerCase() && profile.name) {
      return profile.name
    }
    const matched = staff.find((m) => m.username?.trim().toLowerCase() === key || m.name.trim().toLowerCase() === key)
    if (matched?.name) return matched.name
    if (profile.name && key && profile.name.toLowerCase().includes(key)) return profile.name
    return preferredName?.trim() || raw || 'Warehouse Staff'
  }, [staff, profile.name, username])

  const getShortLogCode = (log: WarehouseAuditLog, prefix: 'MOV' | 'LOC', fallbackIdx: number): string => {
    if (log.eventCode && log.eventCode.trim()) return log.eventCode.trim()
    if (/^(MOV|LOC)-\d+$/i.test(log.id)) return log.id.toUpperCase()
    return `${prefix}-${String(fallbackIdx + 1).padStart(3, '0')}`
  }

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase()
    return logs.filter((log) => {
      const displayActor = resolveDisplayByIdentifier(log.actor, log.actorName).toLowerCase()
      const shortId = (log.eventCode || log.id).toLowerCase()
      const mSearch =
        q === '' ||
        shortId.includes(q) ||
        log.reference.toLowerCase().includes(q) ||
        log.detail.toLowerCase().includes(q) ||
        log.actor.toLowerCase().includes(q) ||
        displayActor.includes(q) ||
        log.location.toLowerCase().includes(q)
      const withinRange = range === 'All' || (log.createdAt && Date.parse(log.createdAt) >= since)
      return mSearch && withinRange
    })
  }, [logs, search, range, since, resolveDisplayByIdentifier])

  const movementLogs = isRealMode && typeTab === 'All' ? filteredLogs : filteredLogs.filter((l) => l.type === 'Receipt' || l.type === 'Dispatch')
  const pagedMovementLogs = movementLogs.slice(
    (Math.min(activityPage, Math.max(1, Math.ceil(movementLogs.length / activityRowsPerPage))) - 1) * activityRowsPerPage,
    Math.min(activityPage, Math.max(1, Math.ceil(movementLogs.length / activityRowsPerPage))) * activityRowsPerPage
  )

  const reviewedAdjustments = useMemo(() => {
    const q = search.trim().toLowerCase()
    return adjustments.filter((adj) => {
      if (adj.status === 'Pending Review') return false
      const reporterName = resolveDisplayByIdentifier(adj.reportedBy, adj.reportedByName)
      const mSearch =
        q === '' ||
        adj.id.toLowerCase().includes(q) ||
        adj.product.toLowerCase().includes(q) ||
        adj.sku.toLowerCase().includes(q) ||
        adj.reason.toLowerCase().includes(q) ||
        reporterName.toLowerCase().includes(q) ||
        adj.reportedBy.toLowerCase().includes(q)
      const withinRange =
        range === 'All' ||
        (adj.createdAtUtc ? Date.parse(adj.createdAtUtc) >= since : true)
      return mSearch && withinRange
    })
  }, [adjustments, search, range, since, resolveDisplayByIdentifier])

  const pagedCorrections = reviewedAdjustments.slice(
    (Math.min(correctionPage, Math.max(1, Math.ceil(reviewedAdjustments.length / correctionRowsPerPage))) - 1) * correctionRowsPerPage,
    Math.min(correctionPage, Math.max(1, Math.ceil(reviewedAdjustments.length / correctionRowsPerPage))) * correctionRowsPerPage
  )

  const damagedHistoryRows = useMemo(() => {
    const allDamaged = buildDamagedProductsRegister({ exceptions, adjustments, products })
    const q = search.trim().toLowerCase()
    return allDamaged.filter((row) => {
      const reporterName = resolveDisplayByIdentifier(row.reportedBy)
      return (
        q === '' ||
        row.id.toLowerCase().includes(q) ||
        row.product.toLowerCase().includes(q) ||
        row.sku.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q) ||
        row.details.toLowerCase().includes(q) ||
        row.supplier.toLowerCase().includes(q) ||
        reporterName.toLowerCase().includes(q)
      )
    })
  }, [exceptions, adjustments, products, search, resolveDisplayByIdentifier])

  const pagedDamagedHistory = damagedHistoryRows.slice(
    (Math.min(damagedPage, Math.max(1, Math.ceil(damagedHistoryRows.length / damagedRowsPerPage))) - 1) * damagedRowsPerPage,
    Math.min(damagedPage, Math.max(1, Math.ceil(damagedHistoryRows.length / damagedRowsPerPage))) * damagedRowsPerPage
  )

  const relocationLogs = filteredLogs.filter((l) => l.type === 'Relocation')
  const pagedRelocationLogs = relocationLogs.slice(
    (Math.min(locationPage, Math.max(1, Math.ceil(relocationLogs.length / locationRowsPerPage))) - 1) * locationRowsPerPage,
    Math.min(locationPage, Math.max(1, Math.ceil(relocationLogs.length / locationRowsPerPage))) * locationRowsPerPage
  )

  const filteredExceptions = useMemo(() => {
    const q = search.trim().toLowerCase()
    return exceptions.filter((exc) => {
      const reporterName = resolveDisplayByIdentifier(exc.reportedBy, exc.reportedByName)
      return (
        q === '' ||
        exc.id.toLowerCase().includes(q) ||
        exc.product.toLowerCase().includes(q) ||
        exc.sku.toLowerCase().includes(q) ||
        exc.type.toLowerCase().includes(q) ||
        reporterName.toLowerCase().includes(q)
      )
    })
  }, [exceptions, search, resolveDisplayByIdentifier])

  const pagedExceptions = filteredExceptions.slice(
    (Math.min(exceptionPage, Math.max(1, Math.ceil(filteredExceptions.length / exceptionRowsPerPage))) - 1) * exceptionRowsPerPage,
    Math.min(exceptionPage, Math.max(1, Math.ceil(filteredExceptions.length / exceptionRowsPerPage))) * exceptionRowsPerPage
  )

  const exportLogs = !isRealMode || typeTab === 'All' ? filteredLogs
    : typeTab === 'Stock Movements' ? movementLogs
    : typeTab === 'Storage Locations' ? relocationLogs
    : filteredLogs.filter(log => log.type === (typeTab === 'Stock Corrections' ? 'Adjustment' : 'Exception'))

  const resetFilters = () => {
    setSearch('')
    setTypeTab('All')
    setRange('All')
    setActivityPage(1)
    setCorrectionPage(1)
    setDamagedPage(1)
    setLocationPage(1)
    setExceptionPage(1)
  }

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-page-header">
        <div>
          <span className="wm-eyebrow">CENTRAL WAREHOUSE / HISTORY</span>
          <h2>Warehouse History</h2>
          <p>Warehouse and branch transactions, adjustments, locations and exceptions — in one view.</p>
        </div>
        <div className="wm-page-header-actions">
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--sm"
            onClick={() => {
              downloadWarehouseCsv(
                `warehouse-audit-history-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Timestamp', 'Type', 'Reference', 'Detail', 'Actor', 'Location'],
                exportLogs.map((l) => [l.timestamp, l.type, l.reference, l.detail, l.actor, l.location])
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
            <span className="wm-metric-title">{isRealMode ? 'Recent activity' : 'Total Movements'}</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--blue">
              <WarehouseIcon name="history" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{isRealMode ? logs.length : '1,248'}</span></div>
          <span className="wm-metric-foot">Overall logged warehouse events</span>
        </div>
        <div className="wm-metric-card wm-metric-card--green">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Received / Purchasing</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green">
              <WarehouseIcon name="truck" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{isRealMode ? logs.filter((l) => l.type === 'Receipt').length : 486}</span></div>
          <span className="wm-metric-foot">Supplier inbound receipts</span>
        </div>
        <div className="wm-metric-card wm-metric-card--blue">
          <div className="wm-metric-head">
            <span className="wm-metric-title">{isRealMode ? 'Dispatch activity' : 'Dispatched / Branches'}</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--blue">
              <WarehouseIcon name="arrowUpRight" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{isRealMode ? logs.filter((l) => l.type === 'Dispatch').length : 592}</span></div>
          <span className="wm-metric-foot">Branch replenishment dispatches</span>
        </div>
        <div className="wm-metric-card wm-metric-card--amber">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Approved Adjustments</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--amber">
              <WarehouseIcon name="adjustments" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{isRealMode ? adjustments.filter((a) => a.status === 'Approved').length : 170}</span></div>
          <span className="wm-metric-foot">Cycle count & variance adjustments</span>
        </div>
      </div>

      {/* Select History Type Filter Card */}
      <section className="wm-card">
        <div>
          <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '10px' }}>Select History Type</h3>
          <div className="wm-pill-tabs">
            {(['All', 'Stock Movements', 'Stock Corrections', 'Damaged Products', 'Storage Locations', 'Exceptions'] as const).map((tab) => (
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

        <div className="wm-filter-grid">
          <div className="wm-search-wrap">
            <WarehouseIcon name="search" size={14} className="wm-search-icon" />
            <input
              type="text"
              placeholder="Search ID, product, SKU or staff"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setActivityPage(1)
                setCorrectionPage(1)
                setDamagedPage(1)
                setLocationPage(1)
                setExceptionPage(1)
              }}
            />
          </div>
          <select className="wm-select" value={range} onChange={event => { setRange(event.target.value); setSince(Date.now() - Number.parseInt(event.target.value, 10) * 86400000) }} disabled={!isRealMode}>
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
              <h3 style={{ fontSize: '16px', fontWeight: 700 }}>{isRealMode && typeTab === 'All' ? 'Recent warehouse activity' : 'Stock Movement History'}</h3>
              <p>Incoming deliveries from Purchasing and outgoing stock to branches.</p>
            </div>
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
                {isRealMode && movementLogs.length === 0 && <tr><td className="wm-empty-cell" colSpan={6}>No activity records match this view.</td></tr>}
                {pagedMovementLogs.map((log, index) => {
                  const safePage = Math.min(activityPage, Math.max(1, Math.ceil(movementLogs.length / activityRowsPerPage)))
                  const shortCode = getShortLogCode(log, 'MOV', (safePage - 1) * activityRowsPerPage + index)
                  const displayTime = log.createdAt ? formatWarehouseLocalDateTime(log.createdAt) : log.timestamp
                  return (
                  <tr key={log.id + '-' + index}>
                    <td><strong>{shortCode}</strong></td>
                    <td className="wm-td-muted">{displayTime}</td>
                    <td>
                      <span className={log.type === 'Receipt' ? 'wm-text-green' : 'wm-text-red'} style={{ fontWeight: 600 }}>
                        {log.type}
                      </span>
                    </td>
                    <td>{log.detail}</td>
                    <td className="wm-td-muted">{log.reference}</td>
                    <td>{resolveDisplayByIdentifier(log.actor, log.actorName)}</td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <HistoryPaginationBar
            total={movementLogs.length}
            page={activityPage}
            rowsPerPage={activityRowsPerPage}
            label="activities"
            onPageChange={setActivityPage}
            onRowsPerPageChange={(next) => {
              setActivityRowsPerPage(next)
              setActivityPage(1)
            }}
          />
        </section>
      )}

      {/* Section 2: Stock Correction History */}
      {(typeTab === 'All' || typeTab === 'Stock Corrections') && (
        <section className="wm-card">
          <div className="wm-card-head">
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Stock Correction History</h3>
              <p>Reviewed supplier variance &amp; stock correction decisions (Approved / Rejected).</p>
            </div>
          </div>
          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Correction ID</th>
                  <th>Product / SKU</th>
                  <th>Recorded → Adjusted</th>
                  <th>Difference</th>
                  <th>Reason &amp; Staff</th>
                  <th>Decision</th>
                  <th>Date &amp; Time</th>
                </tr>
              </thead>
              <tbody>
                {pagedCorrections.length === 0 && (
                  <tr>
                    <td className="wm-empty-cell" colSpan={7}>No stock correction history records match this view.</td>
                  </tr>
                )}
                {pagedCorrections.map((adj) => {
                  const reporterName = resolveDisplayByIdentifier(adj.reportedBy, adj.reportedByName)
                  const diffLabel =
                    adj.variance < 0
                      ? `${adj.variance} units (${Math.abs(adj.variance)} short)`
                      : adj.variance > 0
                      ? `+${adj.variance} units (+${adj.variance} extra)`
                      : '0 units (matched)'
                  return (
                    <tr key={adj.id}>
                      <td><strong>{adj.id}</strong></td>
                      <td>
                        <strong>{adj.product}</strong>
                        <small className="wm-d-block wm-td-muted">{adj.sku}</small>
                      </td>
                      <td>{adj.recordedQty} → <strong>{adj.countedQty} units</strong></td>
                      <td>
                        <strong className={adj.variance < 0 ? 'wm-text-red' : 'wm-text-green'}>
                          {diffLabel}
                        </strong>
                      </td>
                      <td>
                        <span>{adj.reason}</span>
                        <small className="wm-d-block wm-td-muted">By {reporterName}</small>
                      </td>
                      <td>
                        <span
                          className={`wm-status-pill ${
                            adj.status === 'Approved' ? 'wm-status-pill--approved' : 'wm-status-pill--rejected'
                          }`}
                        >
                          <span className="wm-status-dot" />
                          {adj.status}
                        </span>
                      </td>
                      <td className="wm-td-muted">{formatWarehouseLocalDateTime(adj.createdAtUtc || adj.date)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <HistoryPaginationBar
            total={reviewedAdjustments.length}
            page={correctionPage}
            rowsPerPage={correctionRowsPerPage}
            label="corrections"
            onPageChange={setCorrectionPage}
            onRowsPerPageChange={(next) => {
              setCorrectionRowsPerPage(next)
              setCorrectionPage(1)
            }}
          />
        </section>
      )}

      {/* Section 3: Damaged Product History */}
      {(typeTab === 'All' || typeTab === 'Damaged Products') && (
        <section className="wm-card">
          <div className="wm-card-head">
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Damaged Product History</h3>
              <p>Complete history of damaged stock reports by supplier or within the warehouse.</p>
            </div>
          </div>
          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Product / SKU</th>
                  <th>Damage Category</th>
                  <th>Affected Qty</th>
                  <th>Reason &amp; Details</th>
                  <th>Reported By</th>
                  <th>Status</th>
                  <th>Date &amp; Time</th>
                </tr>
              </thead>
              <tbody>
                {pagedDamagedHistory.length === 0 && (
                  <tr>
                    <td className="wm-empty-cell" colSpan={8}>No damaged product history records match this view.</td>
                  </tr>
                )}
                {pagedDamagedHistory.map((row) => {
                  const displayStatus = row.status === 'Open' ? 'Pending' : row.status
                  return (
                    <tr key={`${row.sourceKind}-${row.id}`}>
                      <td><strong>{row.id}</strong></td>
                      <td>
                        <strong>{row.product}</strong>
                        <small className="wm-d-block wm-td-muted">{row.sku} · {row.location}</small>
                      </td>
                      <td>
                        <span
                          className={`wm-status-pill ${
                            row.category === 'Damaged by Supplier' ? 'wm-status-pill--low-stock' : 'wm-status-pill--out-of-stock'
                          }`}
                        >
                          <span className="wm-status-dot" />
                          {row.category}
                        </span>
                      </td>
                      <td><strong className="wm-text-red">{row.qty} {row.unit}</strong></td>
                      <td><span>{row.details}</span></td>
                      <td>{resolveDisplayByIdentifier(row.reportedBy)}</td>
                      <td>
                        <span
                          className={`wm-status-pill ${
                            row.status === 'Approved' || row.status === 'Resolved'
                              ? 'wm-status-pill--approved'
                              : row.status === 'Rejected'
                              ? 'wm-status-pill--rejected'
                              : 'wm-status-pill--pending'
                          }`}
                        >
                          <span className="wm-status-dot" />
                          {displayStatus}
                        </span>
                      </td>
                      <td className="wm-td-muted">{row.reportedDate}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <HistoryPaginationBar
            total={damagedHistoryRows.length}
            page={damagedPage}
            rowsPerPage={damagedRowsPerPage}
            label="damaged records"
            onPageChange={setDamagedPage}
            onRowsPerPageChange={(next) => {
              setDamagedRowsPerPage(next)
              setDamagedPage(1)
            }}
          />
        </section>
      )}

      {/* Section 4: Storage Location Update History */}
      {(typeTab === 'All' || typeTab === 'Storage Locations') && (
        <section className="wm-card">
          <div className="wm-card-head">
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Storage Location Update History</h3>
              <p>Track product relocations and zone, rack or shelf changes.</p>
            </div>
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
                {isRealMode && relocationLogs.length === 0 && <tr><td className="wm-empty-cell" colSpan={5}>No relocations match this view.</td></tr>}
                {pagedRelocationLogs.map((log, index) => {
                  const safeLocPage = Math.min(locationPage, Math.max(1, Math.ceil(relocationLogs.length / locationRowsPerPage)))
                  const shortLocCode = getShortLogCode(log, 'LOC', (safeLocPage - 1) * locationRowsPerPage + index)
                  const displayTime = log.createdAt ? formatWarehouseLocalDateTime(log.createdAt) : log.timestamp
                  return (
                  <tr key={log.id + '-loc-' + index}>
                    <td><strong>{shortLocCode}</strong></td>
                    <td className="wm-td-muted">{log.reference}</td>
                    <td>{log.detail}</td>
                    <td>{resolveDisplayByIdentifier(log.actor, log.actorName)}</td>
                    <td className="wm-td-muted">{displayTime}</td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <HistoryPaginationBar
            total={relocationLogs.length}
            page={locationPage}
            rowsPerPage={locationRowsPerPage}
            label="location events"
            onPageChange={setLocationPage}
            onRowsPerPageChange={(next) => {
              setLocationRowsPerPage(next)
              setLocationPage(1)
            }}
          />
        </section>
      )}

      {/* Section 5: Exceptions History */}
      {(typeTab === 'All' || typeTab === 'Exceptions') && (
        <section className="wm-card">
          <div className="wm-card-head">
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Exceptions History</h3>
              <p>Warehouse and branch-reported damages, expiry and transfer issues.</p>
            </div>
          </div>
          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Exception ID</th>
                  <th>Issue / Product</th>
                  <th>Reported By</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Date &amp; Time</th>
                </tr>
              </thead>
              <tbody>
                {isRealMode && filteredExceptions.length === 0 && <tr><td className="wm-empty-cell" colSpan={6}>No exceptions match this view.</td></tr>}
                {pagedExceptions.map((exc) => {
                  const displayStatus = exc.status === 'Open' ? 'Pending' : exc.status
                  return (
                  <tr key={exc.id}>
                    <td><strong>{exc.id}</strong></td>
                    <td>{exc.type} · {exc.product}</td>
                    <td className="wm-td-muted">{resolveDisplayByIdentifier(exc.reportedBy, exc.reportedByName)}</td>
                    <td>
                      <strong className={exc.severity === 'High' ? 'wm-text-red' : 'wm-text-amber'}>
                        {exc.severity}
                      </strong>
                    </td>
                    <td>
                      <span
                        className={`wm-status-pill ${
                          exc.status === 'Approved' || exc.status === 'Resolved'
                            ? 'wm-status-pill--approved'
                            : exc.status === 'Rejected'
                            ? 'wm-status-pill--rejected'
                            : 'wm-status-pill--pending'
                        }`}
                      >
                        <span className="wm-status-dot" />
                        {displayStatus}
                      </span>
                    </td>
                    <td className="wm-td-muted">{formatWarehouseLocalDateTime(exc.createdAtUtc || exc.reportedDate)}</td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <HistoryPaginationBar
            total={filteredExceptions.length}
            page={exceptionPage}
            rowsPerPage={exceptionRowsPerPage}
            label="exceptions"
            onPageChange={setExceptionPage}
            onRowsPerPageChange={(next) => {
              setExceptionRowsPerPage(next)
              setExceptionPage(1)
            }}
          />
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
