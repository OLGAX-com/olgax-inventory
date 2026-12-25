import type { Dispatch, SetStateAction } from 'react'
import { useState } from 'react'

/** Fills an empty warehouse with the standard zones, products and shelves. */
export function useWarehouseSetup({
  setLocationError,
  initializeZones,
  setNotice,
  initializeLocationCatalog,
}: {
  setLocationError: Dispatch<SetStateAction<string>>
  initializeZones: () => Promise<void>
  setNotice: Dispatch<SetStateAction<{ title: string; desc: string } | null>>
  initializeLocationCatalog: () => Promise<void>
}) {
  const [initializingZones, setInitializingZones] = useState(false)
  const [initializingCatalog, setInitializingCatalog] = useState(false)
  const handleInitializeZones = async () => {
    setLocationError('')
    setInitializingZones(true)
    try {
      await initializeZones()
      setNotice({
        title: 'Storage Zones Initialized',
        desc: 'Added the 10 standard storage zones (Zones A–J) to Central Warehouse.',
      })
    } catch (err) {
      setLocationError(err instanceof Error ? err.message : 'Unable to initialize storage zones.')
    } finally {
      setInitializingZones(false)
    }
  }
  const handleInitializeCatalog = async () => {
    setLocationError('')
    setInitializingCatalog(true)
    try {
      await initializeLocationCatalog()
      setNotice({
        title: 'Zone Products & Shelves Initialized',
        desc: 'Populated Zones A–J with supermarket products and shelf locations.',
      })
    } catch (err) {
      setLocationError(
        err instanceof Error
          ? err.message
          : 'Unable to populate zone products and shelf locations.',
      )
    } finally {
      setInitializingCatalog(false)
    }
  }

  return { initializingZones, initializingCatalog, handleInitializeZones, handleInitializeCatalog }
}
