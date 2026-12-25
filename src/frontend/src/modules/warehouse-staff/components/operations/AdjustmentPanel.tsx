import { useState } from 'react'
import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import type { WarehouseProduct } from '../../types/warehouseStaffTypes'
import { warehouseLimits } from '../../../warehouse/warehouseLimits'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'

const adjustmentReasons = [
  'Cycle count discrepancy',
  'Damaged goods',
  'Packaging tear',
  'Spillage',
  'Missing items',
]

/** Staff only ask for a correction. The stock changes after a manager approves it. */
export function AdjustmentPanel({ item }: { item?: WarehouseProduct }) {
  const { live } = useWarehouseStaff()
  const [sent, setSent] = useState(false)
  if (!live) return null
  return (
    <WarehouseStaffPanel
      title="Stock adjustments"
      description="Submit a count for manager review. The request leaves the stock balance unchanged."
    >
      {item ? (
        <form
          className="ws-form-grid"
          onChange={() => setSent(false)}
          onSubmit={async (event) => {
            event.preventDefault()
            const form = event.currentTarget
            const data = new FormData(form)
            if (
              await live.adjust({
                sku: item.sku,
                product: item.name,
                recordedQty: item.stock,
                location: [item.zone, item.bin].filter(Boolean).join(' / ') || item.sku,
                countedQty: Number(data.get('count')),
                reason: String(data.get('reason')).trim(),
              })
            ) {
              form.reset()
              setSent(true)
            }
          }}
        >
          <label>
            Counted units · {item.sku} ({item.stock} on record)
            <input
              type="number"
              name="count"
              min="0"
              max={warehouseLimits.countedQuantity}
              required
            />
          </label>
          <label>
            Reason
            <select required name="reason">
              {adjustmentReasons.map((reason) => (
                <option key={reason}>{reason}</option>
              ))}
            </select>
          </label>
          <button type="submit" className="ws-btn-primary">
            Submit adjustment
          </button>
          {sent && <span role="status">Adjustment submitted.</span>}
        </form>
      ) : (
        <p>Identify a product to submit an adjustment.</p>
      )}
      <div className="ws-table-container">
        <table className="ws-table">
          <thead>
            <tr>
              <th>Request</th>
              <th>SKU</th>
              <th>Recorded</th>
              <th>Counted</th>
              <th>Reason</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {!live.adjustments.length && (
              <tr>
                <td colSpan={6}>No adjustment requests.</td>
              </tr>
            )}
            {live.adjustments.map((adjustment) => (
              <tr key={adjustment.id}>
                <td>{adjustment.id}</td>
                <td>{adjustment.sku}</td>
                <td>{adjustment.recordedQty}</td>
                <td>{adjustment.countedQty}</td>
                <td>{adjustment.reason}</td>
                <td>{adjustment.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </WarehouseStaffPanel>
  )
}
