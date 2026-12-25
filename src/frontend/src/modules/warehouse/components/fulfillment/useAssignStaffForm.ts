import type { Dispatch, SetStateAction } from 'react'
import { useState } from 'react'
import type { CommandResult, PickingTask } from '../../types/warehouseTypes'

/** Chooses the staff member of one picking task. */
export function useAssignStaffForm({
  assignPickingStaff,
  setActionSuccessNotice,
}: {
  assignPickingStaff: (taskId: string, staffName: string) => CommandResult
  setActionSuccessNotice: Dispatch<SetStateAction<string | null>>
}) {
  const [task, setTask] = useState<PickingTask | null>(null)
  const [staffName, setStaffName] = useState('')

  const open = (selected: PickingTask) => {
    setTask(selected)
    setStaffName('')
  }

  const submit = async () => {
    if (!task || !staffName) return
    if ((await assignPickingStaff(task.id, staffName)) === false) return
    setActionSuccessNotice(`Assigned ${staffName} to ${task.id}.`)
    setTask(null)
  }

  return { task, staffName, setStaffName, open, close: () => setTask(null), submit }
}
