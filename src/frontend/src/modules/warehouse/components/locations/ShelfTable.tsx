import { useWarehouse } from '../../data/warehouseStore'
import type { Dispatch, SetStateAction } from 'react'
import { useEditShelfForm } from './useEditShelfForm'
import { useWarehouseSetup } from './useWarehouseSetup'
import { WarehouseIcon } from '../WarehouseIcons'
import type { WarehouseShelfRow } from '../../types/warehouseTypes'

export function ShelfTable({
  rows,
  setup,
  filteredRows,
  selectedRow,
  setSelectedRow,
  setDetailDrawerRow,
  editForm,
}: {
  rows: WarehouseShelfRow[]
  setup: ReturnType<typeof useWarehouseSetup>
  filteredRows: WarehouseShelfRow[]
  selectedRow: WarehouseShelfRow | null
  setSelectedRow: Dispatch<SetStateAction<WarehouseShelfRow | null>>
  setDetailDrawerRow: Dispatch<SetStateAction<WarehouseShelfRow | null>>
  editForm: ReturnType<typeof useEditShelfForm>
}) {
  const { isRealMode } = useWarehouse()

  return (
    <div className="wm-table-wrap">
      <table className="wm-table">
        <thead>
          <tr>
            <th>Location ID</th>
            <th>Storage Zone</th>
            <th>Rack Number</th>
            <th>Shelf Number</th>
            <th>Assigned Products</th>
            <th>Occupancy Status</th>
            <th>Assigned Staff</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {isRealMode && rows.length === 0 && (
            <tr>
              <td className="wm-empty-cell" colSpan={8}>
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '8px 0',
                  }}
                >
                  <span>No storage locations or products assigned in PostgreSQL yet.</span>
                  <button
                    type="button"
                    className="wm-btn wm-btn--primary wm-btn--sm"
                    disabled={setup.initializingCatalog}
                    onClick={() => {
                      void setup.handleInitializeCatalog()
                    }}
                  >
                    {setup.initializingCatalog
                      ? 'Populating Zone Products & Shelves…'
                      : 'Populate Zone Products & Shelves'}
                  </button>
                </div>
              </td>
            </tr>
          )}
          {isRealMode && rows.length > 0 && filteredRows.length === 0 && (
            <tr>
              <td className="wm-empty-cell" colSpan={8}>
                No storage locations match this view.
              </td>
            </tr>
          )}
          {filteredRows.map((row) => (
            <tr
              key={row.id}
              className={selectedRow?.id === row.id ? 'wm-row--selected' : ''}
              onClick={() => setSelectedRow(row)}
              style={{ cursor: 'pointer' }}
            >
              <td>
                <strong className={selectedRow?.id === row.id ? 'wm-text-primary' : ''}>
                  {row.id}
                </strong>
              </td>
              <td>
                <strong>{row.zoneName}</strong>
                <small className="wm-d-block wm-td-muted">{row.zoneCategory}</small>
              </td>
              <td className="wm-td-muted">{row.rack}</td>
              <td className="wm-td-muted">{row.shelf}</td>
              <td>
                <strong>{row.product}</strong>
                <small className="wm-d-block wm-td-muted">{row.sku}</small>
              </td>
              <td>
                <span
                  className={`wm-status-pill ${
                    row.status === 'Occupied' ? 'wm-status-pill--approved' : 'wm-status-pill--blue'
                  }`}
                >
                  <span className="wm-status-dot" />
                  {row.status}
                </span>
              </td>
              <td>{row.staff}</td>
              <td>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <button
                    type="button"
                    className="wm-eye-btn"
                    onClick={(e) => {
                      e.stopPropagation()
                      setDetailDrawerRow(row)
                    }}
                    title="View shelf details"
                  >
                    <WarehouseIcon name="eye" size={16} />
                  </button>
                  <button
                    type="button"
                    className="wm-btn wm-btn--outline wm-btn--xs"
                    onClick={(e) => {
                      e.stopPropagation()
                      editForm.open(row)
                    }}
                    title="Edit shelf status or assigned staff"
                  >
                    Edit
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
