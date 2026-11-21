import { useState, useMemo } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { useWarehouse, type BranchRequest } from '../data/warehouseDemo'
import { WarehouseConfirmModal } from '../components/WarehousePopups'

export function RequestsPage() {
  const { requests, approveBranchRequest, rejectBranchRequest } = useWarehouse()

  const [filterStatus, setFilterStatus] = useState<'All' | 'Pending' | 'Approved' | 'Dispatched' | 'Rejected'>('All')
  const [selectedRequest, setSelectedRequest] = useState<BranchRequest | null>(null)
  const [rejectingRequest, setRejectingRequest] = useState<BranchRequest | null>(null)
  const [rejectReason, setRejectReason] = useState('Stock balance insufficient in central staging.')
  const [confirmationNotice, setConfirmationNotice] = useState<{ title: string; desc: string } | null>(null)

  const filteredRequests = useMemo(() => {
    if (filterStatus === 'All') return requests
    return requests.filter((r) => r.status === filterStatus)
  }, [requests, filterStatus])

  const pendingCount = requests.filter((r) => r.status === 'Pending').length
  const approvedCount = requests.filter((r) => r.status === 'Approved').length
  const dispatchedCount = requests.filter((r) => r.status === 'Dispatched').length

  const handleApprove = (req: BranchRequest) => {
    approveBranchRequest(req.id)
    setSelectedRequest(null)
    setConfirmationNotice({
      title: 'Branch Replenishment Approved',
      desc: `Dispatched ${req.totalUnits} units for ${req.branchName} (${req.id}) to ${req.destinationBay}.`,
    })
  }

  const handleConfirmReject = () => {
    if (!rejectingRequest) return
    rejectBranchRequest(rejectingRequest.id, rejectReason)
    setRejectingRequest(null)
    setConfirmationNotice({
      title: 'Requisition Rejected',
      desc: `Marked ${rejectingRequest.id} as rejected: ${rejectReason}`,
    })
  }

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-page-header">
        <div>
          <h2>Branch Replenishment Requests</h2>
          <p>Review and fulfill stock transfers requested by retail branches across the network.</p>
        </div>
      </div>

      {/* KPI row */}
      <div className="wm-metrics-grid">
        <div className="wm-metric-card wm-metric-card--blue">
          <span className="wm-metric-title">PENDING REQUISITIONS</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">0{pendingCount}</span>
          </div>
          <span className="wm-metric-foot">Awaiting warehouse manager sign-off</span>
        </div>

        <div className="wm-metric-card wm-metric-card--green">
          <span className="wm-metric-title">APPROVED & STAGED</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">0{approvedCount}</span>
          </div>
          <span className="wm-metric-foot">Items allocated at dispatch loading bays</span>
        </div>

        <div className="wm-metric-card wm-metric-card--blue">
          <span className="wm-metric-title">COMPLETED DISPATCHES</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">0{dispatchedCount}</span>
          </div>
          <span className="wm-metric-foot">Waybills completed and departed</span>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="wm-status-tabs">
        {(['All', 'Pending', 'Approved', 'Dispatched', 'Rejected'] as const).map((tab) => (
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

      {/* Requests Table */}
      <div className="wm-table-wrap">
        <table className="wm-table">
          <thead>
            <tr>
              <th>REQUEST ID</th>
              <th>BRANCH DESTINATION</th>
              <th>REQUESTED AT</th>
              <th>ITEMS & UNITS</th>
              <th>DISPATCH BAY</th>
              <th>PRIORITY</th>
              <th>STATUS</th>
              <th>ACTION</th>
            </tr>
          </thead>
          <tbody>
            {filteredRequests.map((req) => (
              <tr key={req.id}>
                <td>
                  <strong>{req.id}</strong>
                </td>
                <td>
                  <strong>{req.branchName}</strong>
                  <small className="wm-d-block wm-td-muted">{req.branchCode}</small>
                </td>
                <td className="wm-td-muted">{req.requestedDate}</td>
                <td>
                  <strong>{req.totalUnits} units</strong>
                  <small className="wm-d-block wm-td-muted">{req.items.length} line items</small>
                </td>
                <td>{req.destinationBay}</td>
                <td>
                  <span
                    className={`wm-badge-priority ${
                      req.priority === 'Urgent'
                        ? 'wm-badge-priority--urgent'
                        : req.priority === 'Standard'
                        ? 'wm-badge-priority--standard'
                        : 'wm-badge-priority--low'
                    }`}
                  >
                    {req.priority}
                  </span>
                </td>
                <td>
                  <span
                    className={`wm-status-pill ${
                      req.status === 'Approved'
                        ? 'wm-status-pill--active'
                        : req.status === 'Dispatched'
                        ? 'wm-status-pill--blue'
                        : req.status === 'Pending'
                        ? 'wm-status-pill--warning'
                        : 'wm-status-pill--error'
                    }`}
                  >
                    {req.status}
                  </span>
                </td>
                <td>
                  <div className="wm-table-actions">
                    <button
                      type="button"
                      className="wm-btn wm-btn--outline wm-btn--xs"
                      onClick={() => setSelectedRequest(req)}
                    >
                      Items →
                    </button>
                    {req.status === 'Pending' && (
                      <>
                        <button
                          type="button"
                          className="wm-btn wm-btn--primary wm-btn--xs"
                          onClick={() => handleApprove(req)}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="wm-btn wm-btn--danger wm-btn--xs"
                          onClick={() => setRejectingRequest(req)}
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Request Line Items Modal */}
      {selectedRequest && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setSelectedRequest(null)}
        >
          <div className="wm-modal-card" role="dialog" aria-label="Requisition Line Items">
            <button
              type="button"
              className="wm-modal-close"
              onClick={() => setSelectedRequest(null)}
              aria-label="Close"
            >
              ×
            </button>

            <div className="wm-modal-title-row">
              <div className="wm-modal-icon-badge">📦</div>
              <div>
                <h2>Requisition Line Items — {selectedRequest.id}</h2>
                <p className="wm-modal-sub">
                  Destination: {selectedRequest.branchName} ({selectedRequest.branchCode}) · Staging:{' '}
                  {selectedRequest.destinationBay}
                </p>
              </div>
            </div>

            <div className="wm-req-items-list">
              {selectedRequest.items.map((item, idx) => (
                <div key={idx} className="wm-req-item-row">
                  <div>
                    <span className="wm-sku-badge">{item.sku}</span>
                    <strong>{item.name}</strong>
                  </div>
                  <strong className="wm-req-item-qty">{item.qty} units</strong>
                </div>
              ))}
            </div>

            {selectedRequest.remarks && (
              <div className="wm-callout-box wm-mt-3">
                <span>Branch Manager Remarks:</span>
                <p>{selectedRequest.remarks}</p>
              </div>
            )}

            <div className="wm-modal-btn-row">
              <button
                type="button"
                className="wm-btn wm-btn--outline"
                onClick={() => setSelectedRequest(null)}
              >
                Close
              </button>
              {selectedRequest.status === 'Pending' && (
                <button
                  type="button"
                  className="wm-btn wm-btn--primary"
                  onClick={() => handleApprove(selectedRequest)}
                >
                  Approve & Release to Bay
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {rejectingRequest && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setRejectingRequest(null)}
        >
          <div className="wm-modal-card wm-modal-card--sm" role="dialog" aria-label="Reject Requisition">
            <div className="wm-modal-icon-badge wm-modal-icon-badge--error">⚠️</div>
            <h2>Reject Requisition {rejectingRequest.id}</h2>
            <p className="wm-modal-sub">
              Enter reason for declining stock dispatch to {rejectingRequest.branchName}.
            </p>

            <label className="wm-label wm-mt-3">
              REJECTION REASON *
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="wm-textarea"
              />
            </label>

            <div className="wm-modal-btn-row">
              <button
                type="button"
                className="wm-btn wm-btn--outline"
                onClick={() => setRejectingRequest(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="wm-btn wm-btn--danger"
                onClick={handleConfirmReject}
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation feedback */}
      {confirmationNotice && (
        <WarehouseConfirmModal
          title={confirmationNotice.title}
          description={confirmationNotice.desc}
          badgeText="Completed"
          onClose={() => setConfirmationNotice(null)}
        />
      )}
    </div>
  )
}
