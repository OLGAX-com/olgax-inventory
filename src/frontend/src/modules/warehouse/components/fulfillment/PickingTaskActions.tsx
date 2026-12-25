import { useWarehouse } from '../../data/warehouseStore'
import type { Dispatch, SetStateAction } from 'react'
import type { PickingTask } from '../../types/warehouseTypes'
import { WarehouseIcon } from '../WarehouseIcons'
import { useBarcodeScan } from './useBarcodeScan'
import { useDiscrepancyForm } from './useDiscrepancyForm'

export function PickingTaskActions({
  task,
  scan,
  discrepancy,
  setActionSuccessNotice,
  setPackingSlipTask,
}: {
  task: PickingTask
  scan: ReturnType<typeof useBarcodeScan>
  discrepancy: ReturnType<typeof useDiscrepancyForm>
  setActionSuccessNotice: Dispatch<SetStateAction<string | null>>
  setPackingSlipTask: Dispatch<SetStateAction<PickingTask | null>>
}) {
  const {
    startPickingTask,
    startPackingTask,
    verifyPickingTask,
    completePackingTask,
    markReadyForDispatch,
  } = useWarehouse()

  return (
    <div className="wm-btn-cluster">
      {task.status === 'Pending' && (
        <button
          type="button"
          className="wm-btn wm-btn--primary wm-btn--xs"
          onClick={() => startPickingTask(task.id)}
        >
          Start Picking
        </button>
      )}

      {task.status === 'In Progress' && (
        <>
          <button
            type="button"
            className="wm-btn wm-btn--primary wm-btn--xs"
            onClick={() => scan.open(task)}
          >
            <WarehouseIcon name="barcode" size={12} />
            <span>Scan & Pick</span>
          </button>
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--xs"
            onClick={() => discrepancy.open(task)}
            title="Report Damaged or Missing Stock"
          >
            Discrepancy
          </button>
        </>
      )}

      {task.status === 'Picked' && (
        <>
          <button
            type="button"
            className="wm-btn wm-btn--primary wm-btn--xs"
            onClick={() => startPackingTask(task.id)}
          >
            Start Packing
          </button>
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--xs"
            onClick={() => verifyPickingTask(task.id)}
          >
            Verify Items
          </button>
        </>
      )}

      {task.status === 'Packing' && (
        <button
          type="button"
          className="wm-btn wm-btn--primary wm-btn--xs"
          onClick={async () => {
            if ((await completePackingTask(task.id)) === false) return
            setActionSuccessNotice(
              `Packing completed for ${task.productName} (${task.id}). Slip generated.`,
            )
          }}
        >
          Complete Packing
        </button>
      )}

      {task.status === 'Packed' && (
        <>
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--xs"
            onClick={() => setPackingSlipTask(task)}
          >
            <WarehouseIcon name="printer" size={12} />
            <span>Slip</span>
          </button>
          <button
            type="button"
            className="wm-btn wm-btn--primary wm-btn--xs"
            onClick={async () => {
              if ((await markReadyForDispatch(task.id)) === false) return
              setActionSuccessNotice(
                `Marked ${task.id} as Ready for Dispatch to ${task.branchName}.`,
              )
            }}
          >
            Ready Dispatch
          </button>
        </>
      )}

      {task.status === 'Discrepancy' && (
        <button
          type="button"
          className="wm-btn wm-btn--outline wm-btn--xs"
          onClick={async () => {
            if ((await startPickingTask(task.id)) === false) return
            setActionSuccessNotice(`Cleared discrepancy hold for ${task.id}. Resumed picking.`)
          }}
        >
          Resume Picking
        </button>
      )}
    </div>
  )
}
