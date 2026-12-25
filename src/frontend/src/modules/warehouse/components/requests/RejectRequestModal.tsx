import type { BranchRequest } from '../../types/warehouseTypes'
import { useState } from 'react'
import { useWarehouse } from '../../data/warehouseStore'
import { warehouseLimits } from '../../warehouseLimits'

/** Asks for the reason. Each request starts with a new text. */
export function RejectRequestModal({
  request,
  onClose,
  onConfirm,
}: {
  request: BranchRequest
  onClose: () => void
  onConfirm: (reason: string) => void
}) {
  const { isRealMode } = useWarehouse()
  const [reason, setReason] = useState(
    isRealMode ? '' : 'Stock balance insufficient in central staging.',
  )

  return (
    <div
      className="wm-modal-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="wm-modal-card wm-modal-card--sm"
        style={{ textAlign: 'left', alignItems: 'stretch' }}
      >
        <h2>Reject {request.id}</h2>
        <label className="wm-label">
          REJECTION REASON
          <textarea
            rows={3}
            className="wm-textarea"
            maxLength={warehouseLimits.reasonLength}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <div className="wm-modal-btn-row">
          <button type="button" className="wm-btn wm-btn--outline" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="wm-btn wm-btn--danger" onClick={() => onConfirm(reason)}>
            Confirm Rejection
          </button>
        </div>
      </div>
    </div>
  )
}
