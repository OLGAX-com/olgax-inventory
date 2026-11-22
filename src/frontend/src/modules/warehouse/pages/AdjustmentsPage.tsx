import { useState, useMemo } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse, type StockAdjustment } from '../data/warehouseDemo'
import { NewAdjustmentModal, WarehouseConfirmModal } from '../components/WarehousePopups'

export function AdjustmentsPage() {
  const { adjustments, approveStockAdjustment, rejectStockAdjustment } = useWarehouse()

  const [filterStatus, setFilterStatus] = useState<string>('All')
  const [newModalOpen, setNewModalOpen] = useState(false)
  const [confirmNotice, setConfirmNotice] = useState<{ title: string; desc: string } | null>(null)

  const filtered = useMemo(() => {
    if (filterStatus === 'All') return adjustments
    return adjustments.filter((a) => a.status === filterStatus)
  }, [adjustments, filterStatus])

  const pendingCount = adjustments.filter((a) => a.status === 'Pending Review').length
  const approvedCount = adjustments.filter((a) => a.status === 'Approved').length
  const netVariance = adjustments.reduce((acc, a) => acc + a.variance, 0)

  const handleApprove = (adj: StockAdjustment) => {
    approveStockAdjustment(adj.id)
    setConfirmNotice({
      title: 'Stock Adjustment Approved',
      desc: `Inventory ledger updated for ${adj.product} (${adj.variance > 0 ? '+' : ''}${adj.variance} units).`,
    })
  }

  const handleReject = (adj: StockAdjustment) => {
    rejectStockAdjustment(adj.id)
    setConfirmNotice({
      title: 'Adjustment Rejected',
      desc: `Count adjustment ${adj.id} was rejected without altering live balance.`,
    })
  }

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-page-header">
        <div>
          <h2>Stock Adjustments & Variance Ledger</h2>
          <p>Authorize physical count reconciliations, damages and discrepancy write-offs.</p>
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

      {/* KPI row */}
      <div className="wm-metrics-grid">
        <div className="wm-metric-card wm-metric-card--amber">
          <span className="wm-metric-title">PENDING REVIEW</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">0{pendingCount}</span>
          </div>
          <span className="wm-metric-foot">Awaiting warehouse manager sign-off</span>
        </div>

        <div className="wm-metric-card wm-metric-card--green">
          <span className="wm-metric-title">APPROVED RECONCILIATIONS</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">0{approvedCount}</span>
          </div>
          <span className="wm-metric-foot">Adjustments applied to catalog balance</span>
        </div>

        <div className="wm-metric-card wm-metric-card--blue">
          <span className="wm-metric-title">NET CYCLE VARIANCE</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{netVariance > 0 ? `+${netVariance}` : netVariance}</span>
          </div>
          <span className="wm-metric-foot">Net physical discrepancy units</span>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="wm-status-tabs">
        {['All', 'Pending Review', 'Approved', 'Recount Requested', 'Rejected'].map((tab) => (
          <button
            key={tab}
            type="button"
            className={`wm-tab-btn ${filterStatus === tab ? 'active' : ''}`}
            onClick={() => setFilterStatus(tab)}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="wm-table-wrap">
        <table className="wm-table">
          <thead>
            <tr>
              <th>ADJUSTMENT ID</th>
              <th>PRODUCT / SKU</th>
              <th>LOCATION</th>
              <th>RECORDED</th>
              <th>COUNTED</th>
              <th>VARIANCE</th>
              <th>REASON CODE</th>
              <th>REPORTED BY</th>
              <th>STATUS</th>
              <th>ACTION</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((adj) => (
              <tr key={adj.id}>
                <td>
                  <strong>{adj.id}</strong>
                  <small className="wm-d-block wm-td-muted">{adj.date}</small>
                </td>
                <td>
                  <strong>{adj.product}</strong>
                  <small className="wm-d-block wm-td-muted">{adj.sku}</small>
                </td>
                <td className="wm-td-muted">{adj.location}</td>
                <td>{adj.recordedQty}</td>
                <td>
                  <strong>{adj.countedQty}</strong>
                </td>
                <td>
                  <strong
                    className={
                      adj.variance < 0 ? 'wm-text-red' : adj.variance > 0 ? 'wm-text-green' : ''
                    }
                  >
                    {adj.variance > 0 ? `+${adj.variance}` : adj.variance}
                  </strong>
                </td>
                <td>
                  <span className="wm-badge-reason">{adj.reason}</span>
                </td>
                <td>
                  <small>{adj.reportedBy}</small>
                </td>
                <td>
                  <span
                    className={`wm-status-pill ${
                      adj.status === 'Approved'
                        ? 'wm-status-pill--active'
                        : adj.status === 'Pending Review'
                        ? 'wm-status-pill--warning'
                        : adj.status === 'Recount Requested'
                        ? 'wm-status-pill--blue'
                        : 'wm-status-pill--error'
                    }`}
                  >
                    {adj.status}
                  </span>
                </td>
                <td>
                  {adj.status === 'Pending Review' ? (
                    <div className="wm-table-actions">
                      <button
                        type="button"
                        className="wm-btn wm-btn--primary wm-btn--xs"
                        onClick={() => handleApprove(adj)}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="wm-btn wm-btn--danger wm-btn--xs"
                        onClick={() => handleReject(adj)}
                      >
                        Reject
                      </button>
                    </div>
                  ) : (
                    <span className="wm-td-muted">Signed off</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {newModalOpen && <NewAdjustmentModal onClose={() => setNewModalOpen(false)} />}
      {confirmNotice && (
        <WarehouseConfirmModal
          title={confirmNotice.title}
          description={confirmNotice.desc}
          badgeText="Verified"
          onClose={() => setConfirmNotice(null)}
        />
      )}
    </div>
  )
}
