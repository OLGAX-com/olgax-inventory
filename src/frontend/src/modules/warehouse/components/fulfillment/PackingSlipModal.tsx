import type { Dispatch, SetStateAction } from 'react'
import type { PickingTask } from '../../types/warehouseTypes'
import { WarehouseIcon } from '../WarehouseIcons'
import { PackingSlipPaper } from './PackingSlipPaper'

export function PackingSlipModal({
  setPackingSlipTask,
  packingSlipTask,
}: {
  setPackingSlipTask: Dispatch<SetStateAction<PickingTask | null>>
  packingSlipTask: PickingTask
}) {
  return (
    <div
      className="wm-modal-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && setPackingSlipTask(null)}
    >
      <div className="wm-modal-card wm-modal-card--lg wm-packing-slip-modal">
        <button type="button" className="wm-modal-close" onClick={() => setPackingSlipTask(null)}>
          ×
        </button>

        {/* Official Slip Printable Format */}
        <PackingSlipPaper packingSlipTask={packingSlipTask} />

        <div className="wm-modal-actions">
          <button
            type="button"
            className="wm-btn wm-btn--outline"
            onClick={() => setPackingSlipTask(null)}
          >
            Close
          </button>
          <button
            type="button"
            className="wm-btn wm-btn--primary"
            onClick={() => {
              window.print()
              setPackingSlipTask(null)
            }}
          >
            <WarehouseIcon name="printer" size={14} />
            <span>Print Packing Slip</span>
          </button>
        </div>
      </div>
    </div>
  )
}
