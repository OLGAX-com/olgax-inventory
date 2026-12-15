import type { AdminDashboardData } from '../../types/types.ts'

// Public fictional presentation data based on the approved Figma illustration.
// This snapshot is independent of Purchasing drafts and all real inventory data.
export const adminDashboardData: AdminDashboardData = {
  totalProducts: 1284,
  pendingOrders: 12,
  todayMovements: 246,
  activeBranches: 3,
  stockFlowChangePercent: 8.4,
  movementSamples: [61, 92, 81, 117, 104, 138, 124, 156, 166, 150, 174, 192],
  lowStockScale: 20,
  lowStock: [
    { id: 'central', location: 'Central warehouse', items: 15 },
    { id: 'branch-01', location: 'Branch 01', items: 11 },
    { id: 'branch-02', location: 'Branch 02', items: 8 },
    { id: 'other', location: 'Other locations', items: 4 },
  ],
  topSellers: [
    { id: 'product-a', name: 'Product A', sku: 'SKU-A001', percentage: 72 },
    { id: 'product-b', name: 'Product B', sku: 'SKU-B002', percentage: 55 },
    { id: 'product-c', name: 'Product C', sku: 'SKU-C003', percentage: 39 },
  ],
  activity: [
    { id: 'inventory-example', kind: 'inventory', title: 'Warehouse inventory updated', description: 'Recorded stock movement · example', when: 'Just now · example' },
    { id: 'order-example', kind: 'order', title: 'Purchase order submitted', description: 'Purchasing', when: '1 hour ago · example' },
    { id: 'permissions-example', kind: 'permissions', title: 'Role permissions reviewed', description: 'Admin', when: '2 hours ago · example' },
  ],
}
