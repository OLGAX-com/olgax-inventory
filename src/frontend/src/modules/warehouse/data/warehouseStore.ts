import { createContext, useContext } from 'react'
import type { WarehouseStore } from '../types/warehouseTypes'

export const WarehouseContext = createContext<WarehouseStore | null>(null)

/** Warehouse data and actions. The Demo and Real providers supply the same shape. */
export function useWarehouse(): WarehouseStore {
  const context = useContext(WarehouseContext)
  if (!context) throw new Error('useWarehouse must be used within WarehouseProvider')
  return context
}
