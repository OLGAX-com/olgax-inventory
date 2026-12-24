import { useState, useMemo } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse, type StockAdjustment } from '../data/warehouseStore'
import { NewAdjustmentModal, WarehouseConfirmModal } from '../components/WarehousePopups'
import { downloadWarehouseCsv } from '../utils/warehouseExport'

function classifyAdjustment(adj: StockAdjustment) {
  const reasonLower = adj.reason.toLowerCase()
  const locLower = adj.location.toLowerCase()
  const isInboundPurchasing =
    reasonLower.includes('purchasing') ||
    reasonLower.includes('inbound') ||
    reasonLower.includes('supplier') ||
    reasonLower.includes('short delivery') ||
    locLower.includes('inbound') ||
    locLower.includes('receiving')

  const requestType = isInboundPurchasing
    ? 'Inbound Purchasing Discrepancy'
    : 'Warehouse Stock Adjustment'

  const isDamaged =
    reasonLower.includes('damag') ||
    reasonLower.includes('tear') ||
    reasonLower.includes('spoil') ||
    reasonLower.includes('spillage') ||
    reasonLower.includes('expir')

  const discrepancyLabel = isDamaged
    ? `Damaged Stock (${adj.reason})`
    : adj.variance < 0
    ? `Short Delivery / Reduced Stock (${adj.reason})`
    : adj.variance > 0
    ? `Excess Stock Received (${adj.reason})`
    : adj.reason

  const varianceSuffix =
    adj.variance < 0
      ? `(${Math.abs(adj.variance)} short / damaged)`
      : adj.variance > 0
      ? `(+${adj.variance} excess)`
      : '(matched)'

  return { requestType, isDamaged, discrepancyLabel, varianceSuffix }
}

export function AdjustmentsPage() {
  const { adjustments, approveStockAdjustment, rejectStockAdjustment, isRealMode } = useWarehouse()

  const [search, setSearch] = useState('')
  const [requestTypeFilter, setRequestTypeFilter] = useState<string>('All')
  const [filterStatus, setFilterStatus] = useState<string>('All')
  const [selectedAdjId, setSelectedAdjId] = useState<string>(adjustments[0]?.id || '')
  const [rejectReason, setRejectReason] = useState('')
  const [newModalOpen, setNewModalOpen] = useState(false)
  const [confirmNotice, setConfirmNotice] = useState<{ title: string; desc: string } | null>(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return adjustments.filter((a) => {
      const info = classifyAdjustment(a)
      const matchSearch =
        q === '' ||
        a.id.toLowerCase().includes(q) ||
        a.product.toLowerCase().includes(q) ||
        a.sku.toLowerCase().includes(q) ||
        a.reportedBy.toLowerCase().includes(q) ||
        a.reason.toLowerCase().includes(q)
      const matchType = requestTypeFilter === 'All' || info.requestType === requestTypeFilter
      const matchStatus = filterStatus === 'All' || a.status === filterStatus
      return matchSearch && matchType && matchStatus
    })
  }, [adjustments, search, requestTypeFilter, filterStatus])

  const selectedAdj: StockAdjustment | undefined =
    filtered.find((a) => a.id === selectedAdjId) || filtered[0]

  const selectedInfo = selectedAdj ? classifyAdjustment(selectedAdj) : null

  const pendingCount = adjustments.filter((a) => a.status === 'Pending Review').length
  const approvedCount = adjustments.filter((a) => a.status === 'Approved').length
  const rejectedCount = adjustments.filter((a) => a.status === 'Rejected').length
  const damageOrShortCount = adjustments.filter(
    (a) => a.variance !== 0 || /damag|short|missing|spillage|tear/i.test(a.reason)
  ).length

  const handleApprove = async (adj: StockAdjustment) => {
    if (await approveStockAdjustment(adj.id) === false) return
    setConfirmNotice({
      title: 'Stock Adjustment Approved',
      desc: `Inventory ledger updated for ${adj.product} (${adj.recordedQty} → ${adj.countedQty} units).`,
    })
  }

  const handleReject = async (adj: StockAdjustment) => {
    if (await rejectStockAdjustment(adj.id) === false) return
    setRejectReason('')
    setConfirmNotice({
      title: 'Adjustment Rejected',
      desc: `Count adjustment ${adj.id} was rejected without altering live balance.`,
    })
  }

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-breadcrumb-bar">
        <span className="wm-breadcrumb-left">
          <WarehouseIcon name="inventory" size={14} />
          AUREVIX Central Warehouse
        </span>
        <span className="wm-breadcrumb-right">{isRealMode ? 'Warehouse operations' : 'Colombo, Sri Lanka'}</span>
      </div>

      <div className="wm-page-header">
        <div>
          <h2>Warehouse Stock Adjustments</h2>
          <p>
            Review physical stock counts, inbound Purchasing delivery variances, and damage or short-supply scans reported by warehouse staff.
          </p>
        </div>
        <div className="wm-page-header-actions">
          <button
            type="button"
            className="wm-btn wm-btn--primary"
            onClick={() => setNewModalOpen(true)}
          >
            <WarehouseIcon name="plus" size={16} />
            <span>Record Adjustment</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="wm-metrics-grid">
        <div className="wm-metric-card wm-metric-card--blue">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Pending Stock Corrections</span>
            <img src="/figma-assets/warehouse/kpi-pending-req.svg" alt="" className="wm-metric-figma-icon" />
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{String((isRealMode ? pendingCount : pendingCount + 6)).padStart(2, '0')}</span>
          </div>
          <span className="wm-metric-foot">Awaiting manager approval</span>
        </div>

        <div className="wm-metric-card wm-metric-card--green">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Approved Corrections</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green"><WarehouseIcon name="box" size={22} /></span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{String((isRealMode ? approvedCount : approvedCount + 10)).padStart(2, '0')}</span>
          </div>
          <span className="wm-metric-foot">Recorded stock updated</span>
        </div>

        <div className="wm-metric-card wm-metric-card--amber">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Rejected Corrections</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--amber"><WarehouseIcon name="exceptions" size={22} /></span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{String((isRealMode ? rejectedCount : rejectedCount + 2)).padStart(2, '0')}</span>
          </div>
          <span className="wm-metric-foot">Recorded stock unchanged</span>
        </div>

        <div className="wm-metric-card wm-metric-card--red">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Damage &amp; Shortage Variances</span>
            <img src="/figma-assets/warehouse/kpi-out-stock.svg" alt="" className="wm-metric-figma-icon" />
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{String(damageOrShortCount).padStart(2, '0')}</span>
          </div>
          <span className="wm-metric-foot">Short deliveries, damaged or missing stock</span>
        </div>
      </div>

      {/* Card 1: Stock Correction Requests + Inline Review Panel */}
      <section className="wm-card">
        <div className="wm-card-head">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Stock Correction Requests</h3>
            <p>Review inbound Purchasing delivery differences, staff scan counts, and damage/shortage reasons before approving stock updates.</p>
          </div>
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--sm"
            onClick={() => {
              downloadWarehouseCsv(
                `warehouse-adjustments-${new Date().toISOString().slice(0, 10)}.csv`,
                ['ID', 'Request Type', 'SKU', 'Product', 'Location', 'Recorded Qty', 'Physical Scan Qty', 'Difference', 'Reason', 'Scanned By (Staff)', 'Scan Date & Time', 'Status'],
                filtered.map((a) => [a.id, classifyAdjustment(a).requestType, a.sku, a.product, a.location, a.recordedQty, a.countedQty, a.variance, a.reason, a.reportedBy, a.date, a.status])
              )
              setConfirmNotice({ title: 'Corrections Exported', desc: 'Stock correction ledger exported to CSV.' })
            }}
          >
            <WarehouseIcon name="download" size={14} />
            <span>Export CSV</span>
          </button>
        </div>

        <div className="wm-filter-grid">
          <div className="wm-filter-field">
            <label>Search requests</label>
            <div className="wm-search-wrap">
              <WarehouseIcon name="search" size={15} className="wm-search-icon" />
              <input
                type="text"
                placeholder="Search ID, product, SKU, staff name, or reason…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="wm-filter-field">
            <label>Request Type</label>
            <select className="wm-select" value={requestTypeFilter} onChange={(e) => setRequestTypeFilter(e.target.value)}>
              <option value="All">All requests</option>
              <option value="Warehouse Stock Adjustment">Warehouse Stock Adjustment</option>
              <option value="Inbound Purchasing Discrepancy">Inbound Purchasing Discrepancy</option>
            </select>
          </div>

          <div className="wm-filter-field">
            <label>Status</label>
            <select className="wm-select" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
              <option value="All">All statuses</option>
              <option value="Pending Review">Pending Approval</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
        </div>

        <div className="wm-table-wrap">
          <table className="wm-table">
            <thead>
              <tr>
                <th>Request ID</th>
                <th>Product / SKU</th>
                <th>Recorded</th>
                <th>Physical Scan</th>
                <th>Difference</th>
                <th>Reason &amp; Staff Scan</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {isRealMode && filtered.length === 0 && <tr><td className="wm-empty-cell" colSpan={8}>No stock adjustments match this view.</td></tr>}
              {filtered.map((adj) => {
                const info = classifyAdjustment(adj)
                return (
                <tr
                  key={adj.id}
                  className={selectedAdj?.id === adj.id ? 'wm-row--selected' : ''}
                  style={{ cursor: 'pointer' }}
                  onClick={() => setSelectedAdjId(adj.id)}
                >
                  <td>
                    <strong>{adj.id}</strong>
                    <small className="wm-d-block wm-td-muted">{adj.date}</small>
                  </td>
                  <td>
                    <strong>{adj.product} · {adj.sku}</strong>
                    <small className="wm-d-block wm-td-muted">{info.requestType}</small>
                  </td>
                  <td className="wm-td-muted">{adj.recordedQty} units</td>
                  <td><strong>{adj.countedQty} units</strong></td>
                  <td>
                    <strong className={adj.variance < 0 ? 'wm-text-red' : adj.variance > 0 ? 'wm-text-green' : ''}>
                      {adj.variance > 0 ? `+${adj.variance}` : adj.variance} units
                    </strong>
                  </td>
                  <td>
                    <strong>{adj.reason}</strong>
                    <small className="wm-d-block wm-td-muted">By {adj.reportedBy}</small>
                  </td>
                  <td>
                    <span
                      className={`wm-status-pill ${
                        adj.status === 'Approved'
                          ? 'wm-status-pill--approved'
                          : adj.status === 'Pending Review'
                          ? 'wm-status-pill--pending'
                          : 'wm-status-pill--rejected'
                      }`}
                    >
                      <span className="wm-status-dot" />
                      {adj.status === 'Pending Review' ? 'Pending' : adj.status}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="wm-eye-btn"
                      onClick={(e) => {
                        e.stopPropagation()
                        setSelectedAdjId(adj.id)
                      }}
                    >
                      <WarehouseIcon name="eye" size={16} />
                    </button>
                  </td>
                </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {selectedAdj && selectedInfo && (
          <div className="wm-inline-review-card">
            <div className="wm-card-head">
              <div>
                <h4 style={{ fontSize: '15px', fontWeight: 700 }}>Review Adjustment Request</h4>
                <small className="wm-td-muted">{selectedAdj.id} · {selectedAdj.status} · Scanned {selectedAdj.date}</small>
              </div>
              <span
                className={`wm-status-pill ${
                  selectedAdj.status === 'Approved'
                    ? 'wm-status-pill--approved'
                    : selectedAdj.status === 'Pending Review'
                    ? 'wm-status-pill--pending'
                    : 'wm-status-pill--rejected'
                }`}
              >
                <span className="wm-status-dot" />
                {selectedAdj.status === 'Pending Review' ? 'Pending' : selectedAdj.status}
              </span>
            </div>

            <div className="wm-kv-table">
              <div className="wm-kv-row"><span>Request Type</span><strong>{selectedInfo.requestType}</strong></div>
              <div className="wm-kv-row"><span>Product / SKU</span><strong>{selectedAdj.product} · {selectedAdj.sku}</strong></div>
              <div className="wm-kv-row"><span>System Recorded Stock</span><strong>{selectedAdj.recordedQty} units</strong></div>
              <div className="wm-kv-row"><span>Physical Stock (Staff Scanning Result)</span><strong>{selectedAdj.countedQty} units</strong></div>
              <div className="wm-kv-row">
                <span>Stock Difference</span>
                <strong className={selectedAdj.variance < 0 ? 'wm-text-red' : selectedAdj.variance > 0 ? 'wm-text-green' : ''}>
                  {selectedAdj.variance > 0 ? `+${selectedAdj.variance}` : selectedAdj.variance} units {selectedInfo.varianceSuffix}
                </strong>
              </div>
              <div className="wm-kv-row">
                <span>Discrepancy Reason (Damage / Short Supply)</span>
                <strong className={selectedInfo.isDamaged || selectedAdj.variance < 0 ? 'wm-text-red' : ''}>
                  {selectedInfo.discrepancyLabel}
                </strong>
              </div>
              <div className="wm-kv-row"><span>Scan Date &amp; Time</span><strong>{selectedAdj.date}</strong></div>
              <div className="wm-kv-row"><span>Scanned By (Warehouse Staff)</span><strong>{selectedAdj.reportedBy} ({selectedAdj.location})</strong></div>
            </div>

            <div className="wm-notice-strip">
              <WarehouseIcon name="alert" size={15} />
              <span>
                Approval changes recorded quantity {selectedAdj.recordedQty} → {selectedAdj.countedQty} and records the audit entry. Rejection keeps {selectedAdj.recordedQty} units.
              </span>
            </div>

            {selectedAdj.status === 'Pending Review' && (
              <div className="wm-two-col" style={{ alignItems: 'end' }}>
                <div>
                  <span className="wm-td-muted wm-d-block" style={{ marginBottom: '6px' }}>Approve Adjustment</span>
                  <button
                    type="button"
                    className="wm-btn wm-btn--primary"
                    onClick={() => handleApprove(selectedAdj)}
                  >
                    <WarehouseIcon name="arrowUpRight" size={16} />
                    <span>Approve Adjustment</span>
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="wm-td-muted">Reject Adjustment:</span>
                    <button
                      type="button"
                      className="wm-btn wm-btn--danger wm-btn--sm"
                      onClick={() => handleReject(selectedAdj)}
                    >
                      Reject Adjustment
                    </button>
                  </div>
                  <input
                    type="text"
                    className="wm-input"
                    hidden={isRealMode}
                    placeholder="Enter rejection reason"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {newModalOpen && <NewAdjustmentModal onClose={() => setNewModalOpen(false)} />}

      {confirmNotice && (
        <WarehouseConfirmModal
          title={confirmNotice.title}
          description={confirmNotice.desc}
          badgeText="Completed"
          backLabel="Done"
          onClose={() => setConfirmNotice(null)}
        />
      )}
    </div>
  )
}
