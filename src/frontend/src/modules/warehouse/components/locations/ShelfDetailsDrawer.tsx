import type { Dispatch, SetStateAction } from 'react'
import { useEditShelfForm } from './useEditShelfForm'
import type { WarehouseShelfRow } from '../../types/warehouseTypes'

export function ShelfDetailsDrawer({
  setDetailDrawerRow,
  detailDrawerRow,
  editForm,
}: {
  setDetailDrawerRow: Dispatch<SetStateAction<WarehouseShelfRow | null>>
  detailDrawerRow: WarehouseShelfRow
  editForm: ReturnType<typeof useEditShelfForm>
}) {
  return (
    <div
      className="wm-drawer-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && setDetailDrawerRow(null)}
    >
      <aside className="wm-drawer" role="dialog" aria-label="Storage Location Details">
        <div className="wm-drawer-head">
          <div>
            <h3>Shelf {detailDrawerRow.id}</h3>
            <small className="wm-td-muted">
              {detailDrawerRow.zoneName} · {detailDrawerRow.zoneCategory}
            </small>
          </div>
          <button
            type="button"
            className="wm-modal-close"
            style={{ position: 'static' }}
            onClick={() => setDetailDrawerRow(null)}
          >
            ×
          </button>
        </div>
        <div className="wm-drawer-body">
          <div className="wm-callout-box">
            <div className="wm-callout-row">
              <span>Rack / Shelf</span>
              <strong>
                Rack {detailDrawerRow.rack} · Shelf {detailDrawerRow.shelf}
              </strong>
            </div>
            <div className="wm-callout-row">
              <span>Occupancy</span>
              <strong>{detailDrawerRow.status}</strong>
            </div>
            <div className="wm-callout-row">
              <span>Assigned Product</span>
              <strong>{detailDrawerRow.product}</strong>
            </div>
            <div className="wm-callout-row">
              <span>SKU / Reference</span>
              <strong>{detailDrawerRow.sku}</strong>
            </div>
            <div className="wm-callout-row">
              <span>Assigned Staff</span>
              <strong>{detailDrawerRow.staff}</strong>
            </div>
          </div>
          <div className="wm-modal-btn-row">
            <button
              type="button"
              className="wm-btn wm-btn--outline"
              onClick={() => {
                const row = detailDrawerRow
                setDetailDrawerRow(null)
                editForm.open(row)
              }}
            >
              Edit Shelf
            </button>
            <button
              type="button"
              className="wm-btn wm-btn--primary"
              onClick={() => setDetailDrawerRow(null)}
            >
              Done
            </button>
          </div>
        </div>
      </aside>
    </div>
  )
}
