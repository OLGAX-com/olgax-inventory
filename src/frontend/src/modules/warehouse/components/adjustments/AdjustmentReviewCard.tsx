import { useWarehouse } from '../../data/warehouseStore'
import type { Dispatch, SetStateAction } from 'react'
import { WarehouseIcon } from '../WarehouseIcons'
import type { StockAdjustment } from '../../types/warehouseTypes'

export function AdjustmentReviewCard({
  selectedAdj,
  handleApprove,
  handleReject,
  rejectReason,
  setRejectReason,
}: {
  selectedAdj: StockAdjustment
  handleApprove: (adj: StockAdjustment) => Promise<void>
  handleReject: (adj: StockAdjustment) => Promise<void>
  rejectReason: string
  setRejectReason: Dispatch<SetStateAction<string>>
}) {
  const { isRealMode } = useWarehouse()

  return (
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
            {selectedAdj.variance > 0 ? `+${selectedAdj.variance}` : selectedAdj.variance} units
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
          Approval changes recorded quantity {selectedAdj.recordedQty} → {selectedAdj.countedQty}{' '}
          and records the audit entry. Rejection keeps {selectedAdj.recordedQty} units.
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
  )
}
