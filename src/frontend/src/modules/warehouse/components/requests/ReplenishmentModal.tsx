import { useReplenishmentForm } from './useReplenishmentForm'
import { useWarehouse } from '../../data/warehouseStore'

export function ReplenishmentModal({ form }: { form: ReturnType<typeof useReplenishmentForm> }) {
  const { isRealMode } = useWarehouse()

  return (
    <div
      className="wm-modal-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && form.close()}
    >
      <div
        className="wm-modal-card wm-modal-card--sm"
        style={{ textAlign: 'left', alignItems: 'stretch' }}
      >
        <h2>New Replenishment Request</h2>
        <label className="wm-label">
          ITEMS TO REPLENISH
          <input
            type="text"
            className="wm-input"
            placeholder="e.g. Keeri Samba Rice 5kg, Fresh Milk 1L"
            value={form.items}
            onChange={(e) => form.setItems(e.target.value)}
          />
        </label>
        <label className="wm-label">
          QUANTITIES SUMMARY
          <input
            type="text"
            className="wm-input"
            value={form.quantities}
            onChange={(e) => form.setQuantities(e.target.value)}
          />
        </label>
        <label className="wm-label">
          NOTES FOR PURCHASING
          <textarea
            rows={2}
            className="wm-textarea"
            value={form.notes}
            onChange={(e) => form.setNotes(e.target.value)}
          />
        </label>
        <div className="wm-modal-btn-row">
          <button type="button" className="wm-btn wm-btn--outline" onClick={form.close}>
            Cancel
          </button>
          <button
            type="button"
            className="wm-btn wm-btn--primary"
            disabled={!form.canSubmit}
            onClick={() => void form.submit()}
          >
            {form.submitting ? 'Saving…' : isRealMode ? 'Record request' : 'Send to Purchasing'}
          </button>
        </div>
      </div>
    </div>
  )
}
