import { useDiscrepancyForm } from './useDiscrepancyForm'
import { WarehouseIcon } from '../WarehouseIcons'

export function DiscrepancyModal({
  discrepancy,
}: {
  discrepancy: ReturnType<typeof useDiscrepancyForm>
}) {
  const { task } = discrepancy
  if (!task) return null

  return (
    <div
      className="wm-modal-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && discrepancy.close()}
    >
      <div className="wm-modal-card wm-modal-card--md">
        <button type="button" className="wm-modal-close" onClick={() => discrepancy.close()}>
          ×
        </button>

        <div className="wm-modal-title-row">
          <div className="wm-modal-icon-badge" style={{ background: '#fee2e2', color: '#ef4444' }}>
            <WarehouseIcon name="alert" size={22} />
          </div>
          <div>
            <h2>Report Picking Discrepancy</h2>
            <p className="wm-modal-sub">
              Item: {task.productName} ({task.sku}) · {task.storageLocation}
            </p>
          </div>
        </div>

        <div className="wm-form-group">
          <label>Discrepancy Reason</label>
          <select
            className="wm-select"
            value={discrepancy.reason}
            onChange={(e) => discrepancy.setReason(e.target.value)}
          >
            <option value="Damaged in storage bin">
              Damaged in storage bin (Carton punctured/crushed)
            </option>
            <option value="Missing / Insufficient physical count">
              Missing / Insufficient physical count
            </option>
            <option value="Broken seal or packaging leak">Broken seal or packaging leak</option>
            <option value="Expired or near-expiry batch found">
              Expired or near-expiry batch found in bin
            </option>
            <option value="Barcode unreadable or label missing">
              Barcode unreadable or label missing
            </option>
          </select>
        </div>

        <div className="wm-form-group">
          <label>Severity Level</label>
          <div className="wm-pill-tabs">
            {(['High', 'Medium', 'Low'] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                className={`wm-pill-tab ${discrepancy.severity === sev ? 'active' : ''}`}
                onClick={() => discrepancy.setSeverity(sev)}
              >
                {sev} Severity
              </button>
            ))}
          </div>
        </div>

        <div className="wm-form-group">
          <label>Investigation Notes & Bin Findings</label>
          <textarea
            className="wm-textarea"
            rows={3}
            placeholder="Describe variance or damage details for Quality Checker review…"
            value={discrepancy.note}
            onChange={(e) => discrepancy.setNote(e.target.value)}
          />
        </div>

        <div className="wm-modal-actions">
          <button
            type="button"
            className="wm-btn wm-btn--outline"
            onClick={() => discrepancy.close()}
          >
            Cancel
          </button>
          <button type="button" className="wm-btn wm-btn--danger" onClick={discrepancy.submit}>
            Submit Discrepancy & Halt Task
          </button>
        </div>
      </div>
    </div>
  )
}
