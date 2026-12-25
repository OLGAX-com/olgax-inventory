import { demoSopChecklist } from '../../data/demo/sop'
import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import { StaffModal } from '../StaffModal'

export function SopChecklistModal({ onClose }: { onClose: () => void }) {
  const { sopChecklist, toggleSopChecklist, isRealMode } = useWarehouseStaff()
  return (
    <StaffModal
      label="Warehouse SOP Standard Checklist"
      className="ws-sop-checklist-modal"
      onClose={onClose}
    >
      <div className="ws-modal-icon-badge">📑</div>
      <h2>Warehouse SOP Standard Checklist</h2>
      <p className="ws-modal-subtext">Daily operational compliance standards for shift staff.</p>

      <div className="ws-sop-checklist-items">
        {isRealMode && !sopChecklist.length && <p>No checklist items recorded.</p>}
        {isRealMode
          ? sopChecklist.map((item) => (
              <div key={item.code} className="ws-sop-checklist-item">
                <input
                  type="checkbox"
                  aria-label={item.title}
                  checked={item.isChecked}
                  onChange={() => void toggleSopChecklist(item.code)}
                />
                <div>
                  <strong>{item.title}</strong>
                  <p>{item.description}</p>
                  <small style={{ color: 'var(--ws-muted)' }}>
                    Updated by {item.updatedBy} · {item.updatedAt}
                  </small>
                </div>
              </div>
            ))
          : demoSopChecklist.map((item) => (
              <div key={item.title} className="ws-sop-checklist-item">
                <input type="checkbox" aria-label={item.title} defaultChecked />
                <div>
                  <strong>{item.title}</strong>
                  <p>{item.description}</p>
                </div>
              </div>
            ))}
      </div>

      <div className="ws-modal-btn-row">
        <button type="button" className="ws-btn ws-btn--primary" onClick={onClose}>
          Done
        </button>
      </div>
    </StaffModal>
  )
}
