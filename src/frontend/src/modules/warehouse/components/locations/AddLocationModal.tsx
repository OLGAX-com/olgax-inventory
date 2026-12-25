import { useWarehouse } from '../../data/warehouseStore'
import { useAddLocationForm } from './useAddLocationForm'
import { useWarehouseSetup } from './useWarehouseSetup'

export function AddLocationModal({
  addForm,
  setup,
  locationError,
  savingLocation,
}: {
  addForm: ReturnType<typeof useAddLocationForm>
  setup: ReturnType<typeof useWarehouseSetup>
  locationError: string
  savingLocation: boolean
}) {
  const { zones, isRealMode } = useWarehouse()

  return (
    <div
      className="wm-modal-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && addForm.setIsOpen(false)}
    >
      <div className="wm-modal-card">
        <button type="button" className="wm-modal-close" onClick={() => addForm.setIsOpen(false)}>
          ×
        </button>
        <h2>Add New Storage Location</h2>
        <form onSubmit={addForm.submit} className="wm-form-vertical">
          <div className="wm-form-grid-2">
            <div className="wm-field">
              <label>Location ID</label>
              <input
                className="wm-input"
                value={addForm.code}
                onChange={(e) => addForm.setCode(e.target.value)}
                required
              />
            </div>
            <div className="wm-field">
              <label>Storage Zone</label>
              <select
                className="wm-select"
                value={addForm.selectedZone}
                onChange={(e) => addForm.setZone(e.target.value)}
                disabled={zones.length === 0}
              >
                {zones.length === 0 && <option value="">No zones initialized yet</option>}
                {zones.map((z) => (
                  <option key={z.id} value={z.code}>
                    {z.name} ({z.category})
                  </option>
                ))}
              </select>
            </div>
            <div className="wm-field">
              <label>Rack Number</label>
              <input
                className="wm-input"
                value={addForm.rack}
                onChange={(e) => addForm.setRack(e.target.value)}
                required
              />
            </div>
            <div className="wm-field">
              <label>Shelf Number</label>
              <input
                className="wm-input"
                value={addForm.shelf}
                onChange={(e) => addForm.setShelf(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="wm-field">
            <label>Assigned Staff</label>
            <input
              className="wm-input"
              value={addForm.staff}
              onChange={(e) => addForm.setStaff(e.target.value)}
              required
            />
          </div>
          {isRealMode && zones.length === 0 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              <span className="wm-td-muted">
                Initialize storage zones before adding a shelf location.
              </span>
              <button
                type="button"
                className="wm-btn wm-btn--outline wm-btn--sm"
                disabled={setup.initializingZones}
                onClick={() => {
                  void setup.handleInitializeZones()
                }}
              >
                {setup.initializingZones ? 'Initializing…' : 'Initialize Zones A–J'}
              </button>
            </div>
          )}
          {locationError && (
            <p className="wm-text-red" style={{ fontSize: '12.5px', margin: 0 }} role="alert">
              {locationError}
            </p>
          )}
          <div className="wm-modal-btn-row">
            <button
              type="button"
              className="wm-btn wm-btn--outline"
              onClick={() => addForm.setIsOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="wm-btn wm-btn--primary"
              disabled={savingLocation || zones.length === 0}
            >
              {savingLocation ? 'Saving...' : 'Create Location'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
