import type {
  RelocationTask,
  WarehouseActivity,
  WarehouseException,
  WarehouseProduct,
  WarehouseTask,
} from '../types/warehouseStaffTypes'

export type PillColour = 'green' | 'amber' | 'blue' | 'red'

/** One colour for each status, so a status looks the same on every page. */
export const activityColours: Record<WarehouseActivity['status'], PillColour> = {
  Scanned: 'green',
  Verified: 'green',
  Received: 'green',
  'Put Away': 'green',
  Recorded: 'blue',
  Flagged: 'red',
}

export const exceptionColours: Record<WarehouseException['status'], PillColour> = {
  'Pending Review': 'amber',
  'Awaiting Action': 'amber',
  'Task Issued': 'blue',
  Resolved: 'green',
}

export const storageColours: Record<WarehouseProduct['status'], PillColour> = {
  Stored: 'green',
  'Needs Relocation': 'amber',
  'Awaiting Putaway': 'blue',
  Quarantined: 'blue',
}

export const relocationColours: Record<RelocationTask['status'], PillColour> = {
  'Relocation requested': 'blue',
  'Putaway assigned': 'amber',
  Completed: 'green',
}

export const taskColours: Record<WarehouseTask['status'], PillColour> = {
  Pending: 'amber',
  'In Progress': 'blue',
  Completed: 'green',
}
