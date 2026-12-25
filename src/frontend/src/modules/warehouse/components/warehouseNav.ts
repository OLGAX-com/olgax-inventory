import type { WarehouseIconName } from './WarehouseIcons'
import type { WarehousePage } from '../types/warehouseTypes'

export const warehouseNavigation: { id: WarehousePage; label: string; icon: WarehouseIconName }[] =
  [
    { id: 'home', label: 'Home', icon: 'home' },
    { id: 'inventory', label: 'Warehouse Inventory', icon: 'inventory' },
    { id: 'requests', label: 'Request', icon: 'request' },
    { id: 'adjustments', label: 'Stock Adjustments', icon: 'adjustments' },
    { id: 'locations', label: 'Storage Locations', icon: 'locations' },
    { id: 'exceptions', label: 'Exceptions', icon: 'exceptions' },
    { id: 'sop', label: 'SOP Audits', icon: 'sop' },
    { id: 'kpi', label: 'KPI', icon: 'kpi' },
    { id: 'staff', label: 'Staff Details', icon: 'staff' },
    { id: 'history', label: 'History', icon: 'history' },
    { id: 'reports', label: 'Reports', icon: 'reports' },
    { id: 'profile', label: 'Profile', icon: 'profile' },
    { id: 'settings', label: 'Settings', icon: 'settings' },
    { id: 'chat', label: 'Chat', icon: 'chat' },
  ]
