import { createContext, useContext } from 'react'
import type { WarehouseStaffStore } from '../types/warehouseStaffTypes'

export const WarehouseStaffContext = createContext<WarehouseStaffStore | null>(null)

/** Warehouse staff data and actions. The Demo and Real providers supply the same shape. */
export function useWarehouseStaff(): WarehouseStaffStore {
  const context = useContext(WarehouseStaffContext)
  if (!context) throw new Error('useWarehouseStaff must be used within WarehouseStaffProvider')
  return context
}
