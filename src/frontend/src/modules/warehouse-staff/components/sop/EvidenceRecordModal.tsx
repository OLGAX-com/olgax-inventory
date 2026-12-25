import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import type { WarehouseSopFinding } from '../../types/warehouseStaffTypes'
import { StaffModal } from '../StaffModal'

type Props = { finding: WarehouseSopFinding; onClose: () => void }

export function EvidenceRecordModal({ finding, onClose }: Props) {
  const { isRealMode } = useWarehouseStaff()
  return (
    <StaffModal
      label="SOP Audit Evidence Record"
      className="ws-sop-evidence-modal"
      onClose={onClose}
    >
      <div className="ws-modal-icon-badge">🔍</div>
      <h2>SOP Audit Evidence Record</h2>
      <p className="ws-modal-subtext">
        Status: <strong>{finding.status}</strong>
      </p>

      <div className="ws-sop-modal-detail-box">
        <div>
          <strong>Finding:</strong> {finding.title}
        </div>
        <div>
          <strong>Reference:</strong> {finding.reference}
        </div>
        <div>
          <strong>Department & Zone:</strong> {finding.department} ({finding.zone})
        </div>
        <div>
          <strong>Submitted At:</strong>{' '}
          {finding.evidenceSubmittedAt || (isRealMode ? '—' : '18 Nov, 16:40')}
        </div>
        <div>
          <strong>Evidence Note:</strong>{' '}
          {finding.evidenceNote ||
            (isRealMode ? '—' : 'Action performed as per standard operating protocol.')}
        </div>
      </div>

      <div className="ws-modal-btn-row">
        <button type="button" className="ws-btn ws-btn--primary" onClick={onClose}>
          Close Record
        </button>
      </div>
    </StaffModal>
  )
}
