import { useWarehouse } from '../../data/warehouseStore'
import type { WarehouseShelfRow } from '../../types/warehouseTypes'
import { useRelocationForm } from './useRelocationForm'

export function RelocationModal({
  relocation,
  rows,
  assignableStaff,
  locationError,
}: {
  relocation: ReturnType<typeof useRelocationForm>
  rows: WarehouseShelfRow[]
  assignableStaff: { username: string; displayName: string }[]
  locationError: string
}) {
  const { products } = useWarehouse()

  return (
    <div
      className="wm-modal-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && relocation.setIsOpen(false)}
    >
      <div className="wm-modal-card">
        <button
          type="button"
          className="wm-modal-close"
          onClick={() => relocation.setIsOpen(false)}
        >
          ×
        </button>
        <h2>Assign Stock Relocation</h2>
        <form
          onSubmit={(e) => {
            void relocation.submit(e)
          }}
          className="wm-form-vertical"
        >
          <div className="wm-field">
            <label>SKU / Product</label>
            <select
              className="wm-select"
              value={relocation.sku}
              onChange={(e) => relocation.setSku(e.target.value)}
              required
            >
              {products
                .filter((p) => p.stock > 0)
                .map((p) => (
                  <option key={p.sku} value={p.sku}>
                    {p.sku} · {p.name} ({p.stock} units)
                  </option>
                ))}
            </select>
          </div>
          <div className="wm-form-grid-2">
            <div className="wm-field">
              <label>Destination Shelf</label>
              <select
                className="wm-select"
                value={relocation.destination}
                onChange={(e) => relocation.setDestination(e.target.value)}
                required
              >
                {rows
                  .filter((r) => r.status !== 'Unavailable / Maintenance')
                  .map((r) => (
                    <option key={r.id} value={r.locationCode}>
                      {r.locationCode} · {r.zoneName} ({r.status})
                    </option>
                  ))}
              </select>
            </div>
            <div className="wm-field">
              <label>Quantity</label>
              <input
                className="wm-input"
                type="number"
                min="1"
                value={relocation.quantity}
                onChange={(e) => relocation.setQuantity(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="wm-form-grid-2">
            <div className="wm-field">
              <label>Assign to Warehouse Staff</label>
              <select
                className="wm-select"
                value={relocation.staff}
                onChange={(e) => relocation.setStaff(e.target.value)}
                required
              >
                {assignableStaff.map((s) => (
                  <option key={s.username} value={`@${s.username}`}>
                    {s.displayName} (@{s.username})
                  </option>
                ))}
              </select>
            </div>
            <div className="wm-field">
              <label>Priority</label>
              <select
                className="wm-select"
                value={relocation.tone}
                onChange={(e) => relocation.setTone(e.target.value as 'blue' | 'amber')}
              >
                <option value="blue">Standard</option>
                <option value="amber">Urgent</option>
              </select>
            </div>
          </div>
          {locationError && (
            <p className="wm-text-red" style={{ fontSize: '12.5px', margin: 0 }} role="alert">
              {locationError}
            </p>
          )}
          <div className="wm-modal-btn-row">
            <button
              type="button"
              className="wm-btn wm-btn--outline"
              onClick={() => relocation.setIsOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" className="wm-btn wm-btn--primary" disabled={relocation.saving}>
              {relocation.saving ? 'Assigning...' : 'Assign Relocation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
