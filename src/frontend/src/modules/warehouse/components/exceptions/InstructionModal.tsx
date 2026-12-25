import { useInstructionForm } from './useInstructionForm'

export function InstructionModal({
  instruction,
}: {
  instruction: ReturnType<typeof useInstructionForm>
}) {
  return (
    <div
      className="wm-modal-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && instruction.close()}
    >
      <div className="wm-modal-card">
        <button type="button" className="wm-modal-close" onClick={instruction.close}>
          ×
        </button>
        <h2>Issue Staff Instruction</h2>
        <form
          onSubmit={(e) => {
            void instruction.submit(e)
          }}
          className="wm-form-vertical"
        >
          <div className="wm-field">
            <label>Instruction Title</label>
            <input
              className="wm-input"
              placeholder="e.g. Quarantine damaged batch immediately"
              value={instruction.title}
              onChange={(e) => instruction.setTitle(e.target.value)}
              required
            />
          </div>
          <div className="wm-form-grid-2">
            <div className="wm-field">
              <label>Affected Product</label>
              <input
                className="wm-input"
                value={instruction.product}
                onChange={(e) => instruction.setProduct(e.target.value)}
                required
              />
            </div>
            <div className="wm-field">
              <label>Priority</label>
              <select
                className="wm-select"
                value={instruction.tone}
                onChange={(e) => instruction.setTone(e.target.value as 'amber' | 'red' | 'blue')}
              >
                <option value="amber">Warning</option>
                <option value="red">Critical</option>
                <option value="blue">Standard</option>
              </select>
            </div>
          </div>
          <div className="wm-field">
            <label>Instruction Details</label>
            <textarea
              rows={3}
              className="wm-textarea"
              value={instruction.detail}
              onChange={(e) => instruction.setDetail(e.target.value)}
              required
            />
          </div>
          {instruction.error && (
            <p className="wm-text-red" style={{ fontSize: '12.5px', margin: 0 }} role="alert">
              {instruction.error}
            </p>
          )}
          <div className="wm-modal-btn-row">
            <button type="button" className="wm-btn wm-btn--outline" onClick={instruction.close}>
              Cancel
            </button>
            <button type="submit" className="wm-btn wm-btn--primary" disabled={instruction.saving}>
              {instruction.saving ? 'Sending...' : 'Send Instruction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
