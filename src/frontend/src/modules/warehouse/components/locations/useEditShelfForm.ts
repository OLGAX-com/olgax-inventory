import type { Dispatch, FormEvent, SetStateAction } from 'react'
import { useState } from 'react'
import type { WarehouseShelfRow } from '../../types/warehouseTypes'

/** Form for the status and the staff of one shelf. */
export function useEditShelfForm({
  setLocationError,
  setSavingLocation,
  updateShelfLocation,
  setNotice,
}: {
  setLocationError: Dispatch<SetStateAction<string>>
  setSavingLocation: Dispatch<SetStateAction<boolean>>
  updateShelfLocation: (
    id: string,
    input: {
      status: 'Occupied' | 'Available' | 'Unavailable / Maintenance'
      assignedStaff: string
      version: number
    },
  ) => Promise<void>
  setNotice: Dispatch<SetStateAction<{ title: string; desc: string } | null>>
}) {
  const [row, setRow] = useState<WarehouseShelfRow | null>(null)
  const [status, setStatus] = useState<WarehouseShelfRow['status']>('Available')
  const [staff, setStaff] = useState('')
  const open = (selected: WarehouseShelfRow) => {
    setLocationError('')
    setRow(selected)
    setStatus(selected.status)
    setStaff(selected.staff)
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!row) return
    setLocationError('')
    setSavingLocation(true)
    try {
      await updateShelfLocation(row.apiId ?? row.id, {
        status,
        assignedStaff: staff.trim(),
        version: row.version ?? 1,
      })
      setRow(null)
      setNotice({
        title: 'Shelf Location Updated',
        desc: `Updated ${row.id} status to ${status} (${staff.trim()}).`,
      })
    } catch (err) {
      setLocationError(err instanceof Error ? err.message : 'Unable to update shelf location.')
    } finally {
      setSavingLocation(false)
    }
  }

  return { row, setRow, status, setStatus, staff, setStaff, open, submit }
}
