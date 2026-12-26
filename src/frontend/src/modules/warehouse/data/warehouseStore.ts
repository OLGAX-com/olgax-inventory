import { createContext, useContext } from 'react'
import type { WarehouseStore } from './warehouseDemo'

export const WarehouseContext = createContext<WarehouseStore | null>(null)

export function useWarehouse(): WarehouseStore {
  const context = useContext(WarehouseContext)
  if (!context) throw new Error('useWarehouse must be used within WarehouseProvider')
  return context
}

export type {
  WarehousePage,
  WarehouseProduct,
  BranchRequest,
  PickingTask,
  StockAdjustment,
  StorageZone,
  WarehouseException,
  ManagerSopScorecard,
} from './warehouseDemo'
export type {
  ManagerSopDeduction,
  WarehouseStaffMember,
  StaffDutySchedule,
  StaffLiveDutyItem,
  WarehouseAuditLog,
  WarehouseNotification,
  WarehouseChatMessage,
  WarehouseConversation,
  WarehouseManagerProfile,
  WarehouseShelfRow,
  WarehouseStore,
} from './warehouseDemo'
