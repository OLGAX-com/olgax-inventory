import { useState, useMemo } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse, type StockAdjustment } from '../data/warehouseStore'
import { NewAdjustmentModal, WarehouseConfirmModal } from '../components/WarehousePopups'
import { downloadWarehouseCsv } from '../utils/warehouseExport'

export function AdjustmentsPage() {
  const {
    products,
    adjustments,
    approveStockAdjustment,
    rejectStockAdjustment,
    supplyAdjustments,
    createSupplyAdjustment,
    isRealMode,
  } = useWarehouse()

  const [search, setSearch] = useState('')
  const [filterStatus, setFilterStatus] = useState<string>('All')
  const [selectedAdjId, setSelectedAdjId] = useState<string>(adjustments[0]?.id || '')
  const [rejectReason, setRejectReason] = useState('')
  const [newModalOpen, setNewModalOpen] = useState(false)
  const [confirmNotice, setConfirmNotice] = useState<{ title: string; desc: string } | null>(null)

  // Regular supply adjustment form state (bottom card in Figma 732:2994)
  const [supplySku, setSupplySku] = useState(products[2]?.sku || products[0]?.sku || '')
  const [proposedQty, setProposedQty] = useState(isRealMode ? '' : '250')
  const [deliveryFreq, setDeliveryFreq] = useState('Weekly')
  const [effectiveDate, setEffectiveDate] = useState(isRealMode ? '' : '01 Jul 2026')
  const [supplyReason, setSupplyReason] = useState(
    isRealMode ? '' : 'Higher demand in summer replenishment cycle',
  )
  const [demoSupplyRequests, setDemoSupplyRequests] = useState([
    {
      id: 'SUP-2026-014',
      product: 'White Sugar 1kg · SKU-SUG',
      current: '200 units',
      requested: '250 units',
      status: 'Pending Review',
    },
    {
      id: 'SUP-2026-012',
      product: 'Zesta Tea 200g · SKU-TEA',
      current: '150 units',
      requested: '120 units',
      status: 'Approved / Scheduled',
    },
    {
      id: 'SUP-2026-009',
      product: 'Wheat Flour 1kg · SKU-FLR',
      current: '120 units',
      requested: '150 units',
      status: 'Rejected',
    },
  ])
  const visibleSupplyRequests = isRealMode ? supplyAdjustments : demoSupplyRequests

  const filtered = useMemo(() => {
    return adjustments.filter((a) => {
      const matchSearch =
        search === '' ||
        a.id.toLowerCase().includes(search.toLowerCase()) ||
        a.product.toLowerCase().includes(search.toLowerCase()) ||
        a.sku.toLowerCase().includes(search.toLowerCase())
      const matchStatus = filterStatus === 'All' || a.status === filterStatus
      return matchSearch && matchStatus
    })
  }, [adjustments, search, filterStatus])

  const selectedAdj: StockAdjustment | undefined =
    filtered.find((a) => a.id === selectedAdjId) || filtered[0]

  const pendingCount = adjustments.filter((a) => a.status === 'Pending Review').length
  const approvedCount = adjustments.filter((a) => a.status === 'Approved').length
  const rejectedCount = adjustments.filter((a) => a.status === 'Rejected').length

  const handleApprove = async (adj: StockAdjustment) => {
    if ((await approveStockAdjustment(adj.id)) === false) return
    setConfirmNotice({
      title: 'Stock Adjustment Approved',
      desc: `Inventory ledger updated for ${adj.product} (${adj.recordedQty} → ${adj.countedQty} units).`,
    })
  }

  const handleReject = async (adj: StockAdjustment) => {
    if ((await rejectStockAdjustment(adj.id)) === false) return
    setRejectReason('')
    setConfirmNotice({
      title: 'Adjustment Rejected',
      desc: `Count adjustment ${adj.id} was rejected without altering live balance.`,
    })
  }

  const handleCreateSupplyRequest = (e: React.FormEvent) => {
    e.preventDefault()
    const prod = products.find((p) => p.sku === supplySku) || (isRealMode ? undefined : products[0])
    const productSummary = `${prod?.name || supplySku} · ${prod?.sku || supplySku}`
    if (isRealMode) {
      if (
        !prod ||
        !supplyReason.trim() ||
        !Number.isInteger(Number(proposedQty)) ||
        Number(proposedQty) < 1
      )
        return
      void createSupplyAdjustment({
        product: productSummary,
        currentQty: `${prod.stock} units`,
        requestedQty: `${proposedQty} units`,
        deliveryFrequency: deliveryFreq,
        effectiveDate,
        reason: supplyReason,
      })
        .then(() => {
          setConfirmNotice({
            title: 'Supply Adjustment Recorded',
            desc: `Submitted recurring ${deliveryFreq.toLowerCase()} supply request for ${productSummary} for review.`,
          })
        })
        .catch(() => {
          /* Provider shows the rejected submission. */
        })
      return
    }
    const nextId = `SUP-2026-0${15 + demoSupplyRequests.length}`
    setDemoSupplyRequests((prev) => [
      {
        id: nextId,
        product: productSummary,
        current: '200 units',
        requested: `${proposedQty} units`,
        status: 'Pending Review',
      },
      ...prev,
    ])
    setConfirmNotice({
      title: 'Supply Adjustment Recorded',
      desc: `Submitted recurring ${deliveryFreq.toLowerCase()} supply request (${nextId}) for review.`,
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
        <span className="wm-breadcrumb-right">
          {isRealMode ? 'Warehouse operations' : 'Colombo, Sri Lanka'}
        </span>
      </div>

      <div className="wm-page-header">
        <div>
          <h2>Warehouse Stock Adjustments</h2>
          <p>
            Review physical stock discrepancies, approve corrections to recorded stock, and route
            supply quantity changes to Purchasing Manager.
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

      {/* 4 KPI Cards (Figma 732:2994) */}
      <div className="wm-metrics-grid">
        <div className="wm-metric-card wm-metric-card--blue">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Pending Stock Corrections</span>
            <img
              src="/figma-assets/warehouse/kpi-pending-req.svg"
              alt=""
              className="wm-metric-figma-icon"
            />
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">
              {String(isRealMode ? pendingCount : pendingCount + 6).padStart(2, '0')}
            </span>
          </div>
          <span className="wm-metric-foot">Awaiting manager approval</span>
        </div>

        <div className="wm-metric-card wm-metric-card--green">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Approved Corrections</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green">
              <WarehouseIcon name="box" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">
              {String(isRealMode ? approvedCount : approvedCount + 10).padStart(2, '0')}
            </span>
          </div>
          <span className="wm-metric-foot">Recorded stock updated</span>
        </div>

        <div className="wm-metric-card wm-metric-card--amber">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Rejected Corrections</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--amber">
              <WarehouseIcon name="exceptions" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">
              {String(isRealMode ? rejectedCount : rejectedCount + 2).padStart(2, '0')}
            </span>
          </div>
          <span className="wm-metric-foot">Recorded stock unchanged</span>
        </div>

        <div className="wm-metric-card wm-metric-card--red">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Supply Adjustment Requests</span>
            <img
              src="/figma-assets/warehouse/kpi-out-stock.svg"
              alt=""
              className="wm-metric-figma-icon"
            />
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">
              {isRealMode
                ? supplyAdjustments.filter((row) => row.status === 'Pending Review').length
                : '05'}
            </span>
          </div>
          <span className="wm-metric-foot">Pending Purchasing Manager review</span>
        </div>
      </div>

      {/* Card 1: Stock Correction Requests + Inline Review Panel */}
      <section className="wm-card">
        <div className="wm-card-head">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Stock Correction Requests</h3>
            <p>
              Review physical stock discrepancies and approve changes to recorded warehouse
              quantities.
            </p>
          </div>
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--sm"
            onClick={() => {
              downloadWarehouseCsv(
                `warehouse-adjustments-${new Date().toISOString().slice(0, 10)}.csv`,
                [
                  'ID',
                  'SKU',
                  'Product',
                  'Location',
                  'Recorded Qty',
                  'Counted Qty',
                  'Variance',
                  'Reason',
                  'Reported By',
                  'Date',
                  'Status',
                ],
                filtered.map((a) => [
                  a.id,
                  a.sku,
                  a.product,
                  a.location,
                  a.recordedQty,
                  a.countedQty,
                  a.variance,
                  a.reason,
                  a.reportedBy,
                  a.date,
                  a.status,
                ]),
              )
              setConfirmNotice({
                title: 'Corrections Exported',
                desc: 'Stock correction ledger exported to CSV.',
              })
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
                placeholder="Search request ID, product or SKU…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="wm-filter-field">
            <label>Request Type</label>
            <select className="wm-select" defaultValue="All">
              <option value="All">All requests</option>
              <option value="Warehouse Stock Adjustment">Warehouse Stock Adjustment</option>
            </select>
          </div>

          <div className="wm-filter-field">
            <label>Status</label>
            <select
              className="wm-select"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
            >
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
                <th>Counted</th>
                <th>Difference</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {isRealMode && filtered.length === 0 && (
                <tr>
                  <td className="wm-empty-cell" colSpan={7}>
                    No stock adjustments match this view.
                  </td>
                </tr>
              )}
              {filtered.map((adj) => (
                <tr
                  key={adj.id}
                  className={selectedAdj?.id === adj.id ? 'wm-row--selected' : ''}
                  style={{ cursor: 'pointer' }}
                  onClick={() => setSelectedAdjId(adj.id)}
                >
                  <td>
                    <strong>{adj.id}</strong>
                  </td>
                  <td>
                    <strong>
                      {adj.product} · {adj.sku}
                    </strong>
                  </td>
                  <td className="wm-td-muted">{adj.recordedQty} units</td>
                  <td>
                    <strong>{adj.countedQty} units</strong>
                  </td>
                  <td>
                    <strong
                      className={
                        adj.variance < 0 ? 'wm-text-red' : adj.variance > 0 ? 'wm-text-green' : ''
                      }
                    >
                      {adj.variance > 0 ? `+${adj.variance}` : adj.variance} units
                    </strong>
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
              ))}
            </tbody>
          </table>
        </div>

        {selectedAdj && (
          <div className="wm-inline-review-card">
            <div className="wm-card-head">
              <div>
                <h4 style={{ fontSize: '15px', fontWeight: 700 }}>Review Adjustment Request</h4>
                <small className="wm-td-muted">
                  {selectedAdj.id} · {selectedAdj.status}
                </small>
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
              <div className="wm-kv-row">
                <span>Request Type</span>
                <strong>Warehouse Stock Adjustment</strong>
              </div>
              <div className="wm-kv-row">
                <span>Product / SKU</span>
                <strong>
                  {selectedAdj.product} · {selectedAdj.sku}
                </strong>
              </div>
              <div className="wm-kv-row">
                <span>System Recorded Stock</span>
                <strong>{selectedAdj.recordedQty} units</strong>
              </div>
              <div className="wm-kv-row">
                <span>Physical Stock (Staff Scanning Result)</span>
                <strong>{selectedAdj.countedQty} units</strong>
              </div>
              <div className="wm-kv-row">
                <span>Stock Difference</span>
                <strong className={selectedAdj.variance < 0 ? 'wm-text-red' : 'wm-text-green'}>
                  {selectedAdj.variance > 0 ? `+${selectedAdj.variance}` : selectedAdj.variance}{' '}
                  units
                </strong>
              </div>
              <div className="wm-kv-row">
                <span>Reason</span>
                <strong>{selectedAdj.reason}</strong>
              </div>
              <div className="wm-kv-row">
                <span>Reported By</span>
                <strong>
                  {selectedAdj.reportedBy} ({selectedAdj.location})
                </strong>
              </div>
            </div>

            <div className="wm-notice-strip">
              <WarehouseIcon name="alert" size={15} />
              <span>
                Approval changes recorded quantity {selectedAdj.recordedQty} →{' '}
                {selectedAdj.countedQty} and records the audit entry. Rejection keeps{' '}
                {selectedAdj.recordedQty} units.
              </span>
            </div>

            {selectedAdj.status === 'Pending Review' && (
              <div className="wm-two-col" style={{ alignItems: 'end' }}>
                <div>
                  <span className="wm-td-muted wm-d-block" style={{ marginBottom: '6px' }}>
                    Approve Adjustment
                  </span>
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
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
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

      {/* Card 2: Regular Supply Adjustments (Figma 732:2994 Bottom) */}
      <section className="wm-card">
        <div className="wm-card-head">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Regular Supply Adjustments</h3>
            <p>
              Request changes to future recurring supply quantities and route them to Purchasing
              Manager.
            </p>
          </div>
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--sm"
            onClick={() => {
              downloadWarehouseCsv(
                `warehouse-supply-adjustments-${new Date().toISOString().slice(0, 10)}.csv`,
                ['ID', 'Product', 'Current Qty', 'Requested Qty', 'Status'],
                visibleSupplyRequests.map((s) => [
                  s.id,
                  s.product,
                  s.current,
                  s.requested,
                  s.status,
                ]),
              )
              setConfirmNotice({
                title: 'Supply Requests Exported',
                desc: 'Recurring supply adjustments exported.',
              })
            }}
          >
            <WarehouseIcon name="download" size={14} />
            <span>Export CSV</span>
          </button>
        </div>

        <form onSubmit={handleCreateSupplyRequest} className="wm-inline-review-card">
          <div className="wm-form-grid-3">
            <div className="wm-field">
              <label>Product / SKU</label>
              <select
                className="wm-select"
                value={supplySku}
                onChange={(e) => setSupplySku(e.target.value)}
              >
                {products.map((p) => (
                  <option key={p.sku} value={p.sku}>
                    {p.name} · {p.sku}
                  </option>
                ))}
              </select>
            </div>
            <div className="wm-field">
              <label>{isRealMode ? 'Current stock' : 'Existing Regular Quantity'}</label>
              <input
                className="wm-input wm-input--disabled"
                value={
                  isRealMode
                    ? String(products.find((p) => p.sku === supplySku)?.stock ?? '—')
                    : '200 units'
                }
                readOnly
              />
            </div>
            <div className="wm-field">
              <label>Proposed Regular Quantity</label>
              <input
                type="number"
                className="wm-input"
                required={isRealMode}
                min={isRealMode ? 1 : undefined}
                value={proposedQty}
                onChange={(e) => setProposedQty(e.target.value)}
              />
            </div>
            <div className="wm-field">
              <label>Delivery Frequency</label>
              <select
                className="wm-select"
                value={deliveryFreq}
                onChange={(e) => setDeliveryFreq(e.target.value)}
              >
                <option value="Weekly">Weekly</option>
                <option value="Bi-weekly">Bi-weekly</option>
                <option value="Monthly">Monthly</option>
              </select>
            </div>
            <div className="wm-field">
              <label>Effective Delivery Date</label>
              <input
                className="wm-input"
                type={isRealMode ? 'date' : 'text'}
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
              />
            </div>
            <div className="wm-field">
              <label>Reason</label>
              <input
                className="wm-input"
                required={isRealMode}
                maxLength={500}
                value={supplyReason}
                onChange={(e) => setSupplyReason(e.target.value)}
              />
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <span className="wm-td-muted">
              Changes affect future replenishment schedules only; current warehouse stock is
              unchanged.
            </span>
            <button
              type="submit"
              className="wm-btn wm-btn--primary wm-btn--sm"
              disabled={
                isRealMode && (!products.some((p) => p.sku === supplySku) || !supplyReason.trim())
              }
            >
              Send Supply Request
            </button>
          </div>
        </form>

        <div className="wm-table-wrap">
          <table className="wm-table">
            <thead>
              <tr>
                <th>Request ID</th>
                <th>Product / SKU</th>
                <th>Current</th>
                <th>Requested</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {isRealMode && visibleSupplyRequests.length === 0 && (
                <tr>
                  <td className="wm-empty-cell" colSpan={5}>
                    No supply requests match this view.
                  </td>
                </tr>
              )}
              {visibleSupplyRequests.map((sr) => (
                <tr key={sr.id}>
                  <td>
                    <strong>{sr.id}</strong>
                  </td>
                  <td>
                    <strong>{sr.product}</strong>
                  </td>
                  <td className="wm-td-muted">{sr.current}</td>
                  <td>
                    <strong>{sr.requested}</strong>
                  </td>
                  <td>
                    <span
                      className={`wm-status-pill ${
                        sr.status.startsWith('Approved')
                          ? 'wm-status-pill--approved'
                          : sr.status === 'Pending Review'
                            ? 'wm-status-pill--pending'
                            : 'wm-status-pill--rejected'
                      }`}
                    >
                      <span className="wm-status-dot" />
                      {sr.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
