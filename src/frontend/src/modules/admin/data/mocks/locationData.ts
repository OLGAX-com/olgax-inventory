import type { AdminLocation } from '../../types/locationTypes.ts'

// Fictional Figma examples, never real facilities, staff assignments or stock.
export const locationData: AdminLocation[] = [
  { id: 'demo-hq', code: 'HQ-001', name: 'HQ / Main Branch', type: 'Branch', status: 'Active', parentId: '', address: '', description: 'Company operations' },
  { id: 'demo-branch-01', code: 'BR-001', name: 'Branch 01', type: 'Branch', status: 'Active', parentId: '', address: '', description: 'Retail outlet' },
  { id: 'demo-branch-02', code: 'BR-002', name: 'Branch 02', type: 'Branch', status: 'Active', parentId: '', address: '', description: 'Retail outlet' },
  { id: 'demo-central', code: 'WH-001', name: 'Central Warehouse', type: 'Warehouse', status: 'Active', parentId: '', address: '', description: 'Main inventory & distribution' },
  { id: 'demo-storage', code: 'ST-001', name: 'Branch Storage', type: 'Storage', status: 'Active', parentId: 'demo-branch-01', address: '', description: '' },
  { id: 'demo-overflow', code: 'WH-002', name: 'Overflow Location', type: 'Warehouse', status: 'Planned', parentId: '', address: '', description: '' },
]
