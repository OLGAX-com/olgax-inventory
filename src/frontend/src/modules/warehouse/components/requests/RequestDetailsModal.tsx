import type { BranchRequest } from '../../types/warehouseTypes'
import { WarehouseIcon } from '../WarehouseIcons'

/** Shows one branch request before it is approved or rejected. */
export function RequestDetailsModal({
  request,
  onClose,
  onApprove,
  onReject,
}: {
  request: BranchRequest
  onClose: () => void
  onApprove: () => void
  onReject: () => void
}) {
  return (
    <div
      className="wm-modal-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="wm-modal-card" role="dialog" aria-label="Branch Request Details">
        <button type="button" className="wm-modal-close" onClick={onClose}>
          ×
        </button>
        <div className="wm-modal-title-row">
          <div className="wm-modal-icon-badge">
            <WarehouseIcon name="request" size={20} />
          </div>
          <div>
            <h2>
              {request.id} · {request.branchName}
            </h2>
            <p className="wm-modal-sub">
              {request.branchCode} · {request.destinationBay} · {request.requestedDate}
            </p>
          </div>
        </div>

        <div className="wm-callout-box">
          {request.items.map((item) => (
            <div key={item.sku} className="wm-callout-row">
              <span>
                {item.name} ({item.sku})
              </span>
              <strong>{item.qty} units</strong>
            </div>
          ))}
        </div>

        <div className="wm-modal-btn-row">
          {request.status === 'Pending' && (
            <>
              <button type="button" className="wm-btn wm-btn--outline" onClick={onReject}>
                Reject Request
              </button>
              <button type="button" className="wm-btn wm-btn--primary" onClick={onApprove}>
                Approve & Dispatch
              </button>
            </>
          )}
          {request.status !== 'Pending' && (
            <button type="button" className="wm-btn wm-btn--primary" onClick={onClose}>
              Close
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
