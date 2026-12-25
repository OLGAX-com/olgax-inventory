import type { CreateShelfLocationInput } from '../../../../services/api/warehouseApiTypes'
import type { StorageZone } from '../../types/warehouseTypes'
import type { Dispatch, FormEvent, SetStateAction } from 'react'
import { useState } from 'react'

/** Form for a new shelf location. */
export function useAddLocationForm({
  isRealMode,
  zones,
  setLocationError,
  setSavingLocation,
  addShelfLocation,
  setNotice,
}: {
  isRealMode: boolean
  zones: StorageZone[]
  setLocationError: Dispatch<SetStateAction<string>>
  setSavingLocation: Dispatch<SetStateAction<boolean>>
  addShelfLocation: (input: CreateShelfLocationInput) => Promise<void>
  setNotice: Dispatch<SetStateAction<{ title: string; desc: string } | null>>
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [code, setCode] = useState(isRealMode ? '' : 'C-R05-S02')
  const [zone, setZone] = useState(isRealMode ? (zones[0]?.code ?? '') : 'ZONE-C')
  const [rack, setRack] = useState(isRealMode ? '' : '05')
  const [shelf, setShelf] = useState(isRealMode ? '' : '02')
  const [staff, setStaff] = useState(isRealMode ? '' : 'Amali Fernando')
  const selectedZone = zone || zones[0]?.code || ''
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!selectedZone) {
      setLocationError('Initialize storage zones first before creating a location.')
      return
    }
    setLocationError('')
    setSavingLocation(true)
    const locationCode = code.trim()
    try {
      await addShelfLocation({
        locationCode,
        zoneCode: selectedZone,
        rack: rack.trim(),
        shelf: shelf.trim(),
        assignedStaff: staff.trim(),
      })
      setIsOpen(false)
      setNotice({
        title: 'Storage Location Added',
        desc: `Created shelf location ${locationCode} in ${selectedZone} assigned to ${staff}.`,
      })
    } catch (err) {
      setLocationError(err instanceof Error ? err.message : 'Unable to save storage location.')
    } finally {
      setSavingLocation(false)
    }
  }

  return {
    isOpen,
    setIsOpen,
    code,
    setCode,
    setZone,
    rack,
    setRack,
    shelf,
    setShelf,
    staff,
    setStaff,
    selectedZone,
    submit,
  }
}
