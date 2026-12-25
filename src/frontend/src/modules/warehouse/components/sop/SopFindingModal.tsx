import { useWarehouse } from '../../data/warehouseStore'
import type { Dispatch, SetStateAction } from 'react'
import type { ManagerSopDeduction } from '../../types/warehouseTypes'

export function SopFindingModal({
  setSelectedDeduction,
  selectedDeduction,
  handleApproveRestoration,
}: {
  setSelectedDeduction: Dispatch<SetStateAction<ManagerSopDeduction | null>>
  selectedDeduction: ManagerSopDeduction
  handleApproveRestoration: (ded: ManagerSopDeduction) => Promise<void>
}) {
  const { isRealMode } = useWarehouse()

  return (
    <div
      className="wm-modal-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && setSelectedDeduction(null)}
    >
      <div className="wm-modal-card">
        <button type="button" className="wm-modal-close" onClick={() => setSelectedDeduction(null)}>
          ×
        </button>
        <h2>{selectedDeduction.criterion}</h2>
        <p className="wm-modal-sub">
          {selectedDeduction.id} · {selectedDeduction.department} ({selectedDeduction.zone})
        </p>
        <div className="wm-callout-box">
          <div className="wm-callout-row">
            <span>Assigned Staff</span>
            <strong>{selectedDeduction.assignedStaff}</strong>
          </div>
          <div className="wm-callout-row">
            <span>Marks Deducted</span>
            <strong className="wm-text-red">{selectedDeduction.marksDeducted}</strong>
          </div>
          <div className="wm-callout-row">
            <span>Status</span>
            <strong>{selectedDeduction.status}</strong>
          </div>
        </div>
        <div className="wm-modal-btn-row">
          <button
            type="button"
            className="wm-btn wm-btn--outline"
            onClick={() => setSelectedDeduction(null)}
          >
            Close
          </button>
          {selectedDeduction.status !== 'Verified & Restored' &&
            (!isRealMode ||
              (selectedDeduction.status === 'Restoration Requested' &&
                selectedDeduction.evidenceNote)) && (
              <button
                type="button"
                className="wm-btn wm-btn--primary"
                onClick={() => handleApproveRestoration(selectedDeduction)}
              >
                Sign Off Containment
              </button>
            )}
        </div>
      </div>
    </div>
  )
}
