import type { Dispatch, SetStateAction } from 'react'
import { useState } from 'react'
import type { CommandResult, PickingTask } from '../../types/warehouseTypes'
import type { ScanMessage } from './pickingRules'
import { checkScannedBarcode, isValidPickedQuantity } from './pickingRules'

/** Barcode check and picked quantity of one picking task. */
export function useBarcodeScan({
  isRealMode,
  confirmPickedQty,
  setActionSuccessNotice,
}: {
  isRealMode: boolean
  confirmPickedQty: (taskId: string, qty: number) => CommandResult
  setActionSuccessNotice: Dispatch<SetStateAction<string | null>>
}) {
  const [task, setTask] = useState<PickingTask | null>(null)
  const [barcode, setBarcode] = useState('')
  const [quantity, setQuantity] = useState<number>(0)
  const [message, setMessage] = useState<ScanMessage | null>(null)

  const open = (selected: PickingTask) => {
    setTask(selected)
    setBarcode('')
    setQuantity(selected.remainingQty > 0 ? selected.remainingQty : selected.approvedQty)
    setMessage(null)
  }

  const verify = () => {
    if (!task) return
    // Demo mode has no scanner, so it uses the correct barcode.
    const code = isRealMode ? barcode.trim() : task.barcode
    setBarcode(code)
    setMessage(checkScannedBarcode(task, code, new Date()))
  }

  const confirm = async () => {
    if (!task) return
    if (!isValidPickedQuantity(quantity, task)) {
      alert('Please enter a valid picked quantity.')
      return
    }
    if ((await confirmPickedQty(task.id, task.pickedQty + quantity)) === false) return
    setActionSuccessNotice(
      `Confirmed picking of ${quantity} units of ${task.productName} for ${task.id}.`,
    )
    setTask(null)
  }

  return {
    task,
    setTask,
    barcode,
    setBarcode,
    quantity,
    setQuantity,
    message,
    setMessage,
    open,
    verify,
    confirm,
  }
}
