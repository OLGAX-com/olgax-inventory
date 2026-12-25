import { useEditShelfForm } from './useEditShelfForm'
import type { WarehouseShelfRow } from '../../types/warehouseTypes'

export function EditShelfModal({
  editForm,
  locationError,
  savingLocation,
}: {
  editForm: ReturnType<typeof useEditShelfForm>
  locationError: string
  savingLocation: boolean
}) {
  const { row } = editForm
  if (!row) return null

  return (
    <div
      className="wm-modal-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && editForm.setRow(null)}
    >
      <div className="wm-modal-card">
        <button type="button" className="wm-modal-close" onClick={() => editForm.setRow(null)}>
          ×
        </button>
        <h2>Edit Shelf {row.id}</h2>
        <form
          onSubmit={(e) => {
            void editForm.submit(e)
          }}
          className="wm-form-vertical"
        >
          <div className="wm-field">
            <label>Occupancy Status</label>
            <select
              className="wm-select"
              value={editForm.status}
              onChange={(e) => editForm.setStatus(e.target.value as WarehouseShelfRow['status'])}
            >
              <option value="Available">Available</option>
              <option value="Occupied">Occupied</option>
              <option value="Unavailable / Maintenance">Unavailable / Maintenance</option>
            </select>
          </div>
          <div className="wm-field">
            <label>Assigned Staff</label>
            <input
              className="wm-input"
              value={editForm.staff}
              onChange={(e) => editForm.setStaff(e.target.value)}
              required
            />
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
              onClick={() => editForm.setRow(null)}
            >
              Cancel
            </button>
            <button type="submit" className="wm-btn wm-btn--primary" disabled={savingLocation}>
              {savingLocation ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
