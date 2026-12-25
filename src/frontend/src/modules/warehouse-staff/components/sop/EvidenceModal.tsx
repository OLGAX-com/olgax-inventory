import { useState } from 'react'
import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import type { WarehouseSopFinding } from '../../types/warehouseStaffTypes'
import { warehouseLimits } from '../../../warehouse/warehouseLimits'
import { StaffModal } from '../StaffModal'

type Props = {
  finding: WarehouseSopFinding
  onClose: () => void
  onSubmitted: () => void
}

/** The form where staff describe how they corrected a finding. */
export function EvidenceModal({ finding, onClose, onSubmitted }: Props) {
  const { submitSopEvidence, isRealMode } = useWarehouseStaff()
  const [note, setNote] = useState(
    isRealMode
      ? ''
      : finding.evidenceNote || `Rectified on ${finding.zone}. Proper containment carried out.`,
  )
  const [photoAttached, setPhotoAttached] = useState(true)
  const [sending, setSending] = useState(false)

  async function submit() {
    setSending(true)
    const saved = await submitSopEvidence(finding.id, note.trim())
    setSending(false)
    if (saved !== false) onSubmitted()
  }

  return (
    <StaffModal
      label="Submit SOP Corrective Evidence"
      className="ws-sop-evidence-modal"
      onClose={onClose}
    >
      <div className="ws-modal-icon-badge">📋</div>
      <h2>Submit SOP Corrective Evidence</h2>
      <p className="ws-modal-subtext">
        Document containment action taken for <strong>{finding.title}</strong> ({finding.reference}
        ).
      </p>

      <div className="ws-sop-modal-detail-box">
        <div>
          <strong>Location:</strong> {finding.zone}
        </div>
        <div>
          <strong>Department:</strong> {finding.department}
        </div>
        <div>
          <strong>Score Deduction:</strong>{' '}
          <span className="ws-sop-points">{finding.points} marks</span>
        </div>
        {finding.containmentAction && (
          <div>
            <strong>Recommended Containment:</strong> {finding.containmentAction}
          </div>
        )}
      </div>

      <div className="ws-sop-form-group">
        <label>
          CORRECTIVE ACTION TAKEN *
          <textarea
            rows={3}
            maxLength={warehouseLimits.evidenceNoteLength}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Describe the containment steps taken"
            className="ws-sop-textarea"
          />
        </label>
      </div>

      {!isRealMode && (
        <div className="ws-sop-form-group">
          <label className="ws-sop-checkbox-label">
            <input
              type="checkbox"
              checked={photoAttached}
              onChange={(e) => setPhotoAttached(e.target.checked)}
            />
            <span>Attach photo proof (verified from mobile handheld camera)</span>
          </label>
        </div>
      )}

      <div className="ws-modal-btn-row">
        <button type="button" className="ws-btn ws-btn--outline" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="ws-btn ws-btn--primary"
          disabled={!note.trim() || sending}
          onClick={() => void submit()}
        >
          Submit Evidence for Review
        </button>
      </div>
    </StaffModal>
  )
}
