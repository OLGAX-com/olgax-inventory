import { createContext, useContext } from 'react'
import type { WarehouseStaffStore } from './warehouseStaffDemo'

export const WarehouseStaffContext = createContext<WarehouseStaffStore | null>(null)

export function useWarehouseStaff(): WarehouseStaffStore {
  const context = useContext(WarehouseStaffContext)
  if (!context) throw new Error('useWarehouseStaff must be used within WarehouseStaffProvider')
  return context
}

export type {
  WarehouseStaffPage,
  WarehouseStaffStore,
  WarehouseProduct,
  WarehouseTask,
  WarehouseActivity,
  WarehouseException,
  ManagerInstruction,
  RelocationTask,
  WarehouseChat,
  WarehouseStaffProfile,
  WarehouseNotification,
  WarehouseSopFinding,
  WarehouseSopDepartmentScore,
} from './warehouseStaffDemo'
