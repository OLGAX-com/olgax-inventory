import { useWarehouse } from '../../data/warehouseStore'
import type { Dispatch, SetStateAction } from 'react'
import { WarehouseIcon } from '../WarehouseIcons'
import type { StockAdjustment } from '../../types/warehouseTypes'

export function AdjustmentTable({
  filtered,
  selectedAdj,
  setSelectedAdjId,
}: {
  filtered: StockAdjustment[]
  selectedAdj: StockAdjustment
  setSelectedAdjId: Dispatch<SetStateAction<string>>
}) {
  const { isRealMode } = useWarehouse()

  return (
    <div className="wm-table-wrap">
      <table className="wm-table">
        <thead>
          <tr>
            <th>Request ID</th>
            <th>Product / SKU</th>
            <th>Recorded</th>
            <th>Counted</th>
            <th>Difference</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {isRealMode && filtered.length === 0 && (
            <tr>
              <td className="wm-empty-cell" colSpan={7}>
                No stock adjustments match this view.
              </td>
            </tr>
          )}
          {filtered.map((adj) => (
            <tr
              key={adj.id}
              className={selectedAdj?.id === adj.id ? 'wm-row--selected' : ''}
              style={{ cursor: 'pointer' }}
              onClick={() => setSelectedAdjId(adj.id)}
            >
              <td>
                <strong>{adj.id}</strong>
              </td>
              <td>
                <strong>
                  {adj.product} · {adj.sku}
                </strong>
              </td>
              <td className="wm-td-muted">{adj.recordedQty} units</td>
              <td>
                <strong>{adj.countedQty} units</strong>
              </td>
              <td>
                <strong
                  className={
                    adj.variance < 0 ? 'wm-text-red' : adj.variance > 0 ? 'wm-text-green' : ''
                  }
                >
                  {adj.variance > 0 ? `+${adj.variance}` : adj.variance} units
                </strong>
              </td>
              <td>
                <span
                  className={`wm-status-pill ${
                    adj.status === 'Approved'
                      ? 'wm-status-pill--approved'
                      : adj.status === 'Pending Review'
                        ? 'wm-status-pill--pending'
                        : 'wm-status-pill--rejected'
                  }`}
                >
                  <span className="wm-status-dot" />
                  {adj.status === 'Pending Review' ? 'Pending' : adj.status}
                </span>
              </td>
              <td>
                <button
                  type="button"
                  className="wm-eye-btn"
                  onClick={(e) => {
                    e.stopPropagation()
                    setSelectedAdjId(adj.id)
                  }}
                >
                  <WarehouseIcon name="eye" size={16} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
