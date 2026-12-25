import { useState } from 'react'
import type { PickingTaskApi } from '../../../../services/api/warehouseApiTypes'
import type { StaffOperations } from '../../types/warehouseStaffTypes'
import { warehouseLimits } from '../../../warehouse/warehouseLimits'

type Props = { task: PickingTaskApi; live: StaffOperations }

/** One task moves through: Pending, In Progress, Picked, Packing, Packed. */
export function PickingTaskCard({ task, live }: Props) {
  const { id, status, pickedQty, approvedQty } = task
  const [barcode, setBarcode] = useState('')
  const [qty, setQty] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  return (
    <article className="ws-operation">
      <div className="ws-operation-caption">
        <strong>
          {task.productName} · {task.sku}
        </strong>
        <span className="ws-pill ws-pill--blue">{status}</span>
      </div>
      <small>
        {id} · {task.requestId} · {task.branchName} · {pickedQty} of {approvedQty} picked
      </small>
      <p>
        {[
          task.storageLocation,
          task.rackShelf,
          task.batchNumber,
          task.expiryDate,
          task.packingSlipId,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {task.discrepancyNote && <p>Discrepancy — {task.discrepancyNote}</p>}
      {(status === 'Pending' || status === 'Discrepancy') && (
        <button type="button" className="ws-btn-primary" onClick={() => void live.startPicking(id)}>
          {status === 'Pending' ? 'Start picking' : 'Resume picking'}
        </button>
      )}
      {status === 'In Progress' && (
        <form
          className="ws-form-grid"
          onSubmit={(event) => {
            event.preventDefault()
            if (!task.barcode || barcode.trim() !== task.barcode)
              return setError('Barcode does not match this task.')
            setError('')
            void live.confirmPicked(id, Number(qty), barcode.trim())
          }}
        >
          <label>
            Scan item barcode
            <input required value={barcode} onChange={(e) => setBarcode(e.target.value)} />
          </label>
          <label>
            Total picked
            <input
              type="number"
              required
              min={pickedQty + 1}
              max={approvedQty}
              value={qty}
              onChange={(e) => setQty(e.target.value)}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button type="submit" className="ws-btn-primary">
            Confirm quantity
          </button>
        </form>
      )}
      {(status === 'Pending' || status === 'In Progress') && (
        <form
          className="ws-form-grid"
          onSubmit={(event) => {
            event.preventDefault()
            if (note.trim()) void live.discrepancy(id, note.trim())
          }}
        >
          <label>
            Discrepancy note
            <input
              required
              maxLength={warehouseLimits.discrepancyNoteLength}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <button type="submit" className="ws-btn-secondary" disabled={!note.trim()}>
            Report discrepancy
          </button>
        </form>
      )}
      {status === 'Picked' && (
        <button type="button" className="ws-btn-primary" onClick={() => void live.startPacking(id)}>
          Start packing
        </button>
      )}
      {status === 'Packing' && (
        <button
          type="button"
          className="ws-btn-primary"
          onClick={() => void live.completePacking(id)}
        >
          Complete packing
        </button>
      )}
      {status === 'Packed' && <p>Awaiting manager dispatch.</p>}
    </article>
  )
}
