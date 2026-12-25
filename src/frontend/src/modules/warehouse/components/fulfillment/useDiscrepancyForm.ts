import type { Dispatch, SetStateAction } from 'react'
import { useState } from 'react'
import type { CommandResult, PickingTask } from '../../types/warehouseTypes'

const defaultReason = 'Damaged in storage bin'

/** Report of a wrong, damaged or missing product found while picking. */
export function useDiscrepancyForm({
  reportPickingDiscrepancy,
  setActionSuccessNotice,
}: {
  reportPickingDiscrepancy: (taskId: string, note: string) => CommandResult
  setActionSuccessNotice: Dispatch<SetStateAction<string | null>>
}) {
  const [task, setTask] = useState<PickingTask | null>(null)
  const [reason, setReason] = useState(defaultReason)
  const [severity, setSeverity] = useState<'High' | 'Medium' | 'Low'>('High')
  const [note, setNote] = useState('')

  // Start empty for each task, so a note cannot be reported for another product.
  const open = (selected: PickingTask) => {
    setTask(selected)
    setReason(defaultReason)
    setSeverity('High')
    setNote('')
  }

  const submit = async () => {
    if (!task) return
    const fullNote = `${reason} (${severity} severity): ${note.trim() || 'Variance detected during picking inspection.'}`
    if ((await reportPickingDiscrepancy(task.id, fullNote)) === false) return
    setActionSuccessNotice(
      `Discrepancy reported for ${task.productName} (${task.id}). Flagged for quality inspection.`,
    )
    setTask(null)
  }

  return {
    close: () => setTask(null),
    task,
    reason,
    setReason,
    severity,
    setSeverity,
    note,
    setNote,
    open,
    submit,
  }
}
