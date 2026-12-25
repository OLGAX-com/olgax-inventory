import type { AdminDashboardData } from '../../types/types.ts'

// Public fictional presentation data based on the approved Figma illustration.
// This snapshot is independent of Purchasing drafts and all real inventory data.
export const adminDashboardData: AdminDashboardData = {
  totalProducts: { available: true, value: 1284, note: 'Fictional catalog records.' },
  activeUsers: { available: true, value: 24, note: 'Fictional active users.' },
  activeBranches: { available: true, value: 3, note: 'Fictional active branches.' },
  activeWarehouses: { available: true, value: 1, note: 'Fictional active warehouses.' },
  pendingOrders: { available: true, value: 12, note: 'Fictional draft purchase orders.' },
  lowStockItems: { available: true, value: 38, note: 'Fictional location-item records.' },
  lowStock: {
    available: true,
    scale: 20,
    note: 'Fictional data.',
    value: [
      { id: 'central', location: 'Central warehouse', items: 15 },
      { id: 'branch-01', location: 'Branch 01', items: 11 },
      { id: 'branch-02', location: 'Branch 02', items: 8 },
      { id: 'other', location: 'Other locations', items: 4 },
    ],
  },
  todayMovements: { available: true, value: 246, note: 'Fictional movements.' },
  stockFlowChangePercent: { available: true, value: 8.4, note: 'Fictional change.' },
  movementSamples: {
    available: true,
    scale: 199,
    note: 'Fictional chart samples.',
    value: [61, 92, 81, 117, 104, 138, 124, 156, 166, 150, 174, 192],
  },
  topSellers: {
    available: true,
    scale: 100,
    note: 'Fictional seller ranking.',
    value: [
      { id: 'product-a', name: 'Product A', sku: 'SKU-A001', percentage: 72 },
      { id: 'product-b', name: 'Product B', sku: 'SKU-B002', percentage: 55 },
      { id: 'product-c', name: 'Product C', sku: 'SKU-C003', percentage: 39 },
    ],
  },
  activity: [
    {
      id: 'inventory-example',
      kind: 'inventory',
      category: 'inventory',
      outcome: 'succeeded',
      title: 'Warehouse inventory updated',
      description: 'Recorded stock movement · example',
      occurredAtUtc: '',
      displayWhen: 'Just now · example',
    },
    {
      id: 'order-example',
      kind: 'order',
      category: 'purchasing',
      outcome: 'succeeded',
      title: 'Purchase order submitted',
      description: 'Purchasing',
      occurredAtUtc: '',
      displayWhen: '1 hour ago · example',
    },
    {
      id: 'permissions-example',
      kind: 'permissions',
      category: 'access',
      outcome: 'succeeded',
      title: 'Role permissions reviewed',
      description: 'Admin',
      occurredAtUtc: '',
      displayWhen: '2 hours ago · example',
    },
  ],
  activityCoverage: 'complete',
  activityNote: 'Fictional activity · no live updates.',
}
