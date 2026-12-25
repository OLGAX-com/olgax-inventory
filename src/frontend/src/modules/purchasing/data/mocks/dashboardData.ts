import type { DashboardData, OrderStatus, PurchaseOrderSummary } from '../../types/types.ts'

// Entirely fictional organizations and amounts. No real supplier/customer records.
const suppliers = [
  { id: 'sup-01', name: 'Demo Serendib Pantry (Pvt) Ltd' },
  { id: 'sup-02', name: 'Demo Ruhunu Essentials' },
  { id: 'sup-03', name: 'Demo Kandurata Provisions' },
]
const records: [number, OrderStatus, string, string, number, boolean][] = [
  [2401, 'Approved', '2026-10-22', 'Kelaniya', 125000, true],
  [2398, 'Partially Received', '2026-10-20', 'Galle', 84750, false],
  [2395, 'Ordered', '2026-10-17', 'Kandy', 176400, false],
  [2391, 'Received', '2026-10-15', 'Kelaniya', 96500, false],
  [2389, 'Draft', '2026-10-13', 'Galle', 43200, true],
  [2386, 'Draft', '2026-10-09', 'Kandy', 58750, true],
  [2382, 'Draft', '2026-10-07', 'Kelaniya', 23750, true],
  [2379, 'Approved', '2026-10-02', 'Galle', 112000, true],
  [2375, 'Approved', '2026-09-29', 'Kandy', 67300, false],
  [2370, 'Ordered', '2026-09-23', 'Kelaniya', 91350, false],
  [2364, 'Ordered', '2026-09-17', 'Galle', 54800, false],
  [2359, 'Partially Received', '2026-09-12', 'Kandy', 138600, false],
  [2351, 'Partially Received', '2026-09-06', 'Kelaniya', 72400, false],
  [2340, 'Closed', '2026-09-01', 'Galle', 105000, false],
]
const notes: Record<OrderStatus, string> = {
  Draft: 'Example draft - review pending',
  Approved: 'Example order - awaiting issue to supplier',
  Ordered: 'Example order - supplier response recorded',
  'Partially Received': 'Example order - warehouse receipt pending review',
  Received: 'Example order - close-out review pending',
  Closed: 'Example order - completed historical record',
}
const orders: PurchaseOrderSummary[] = records.map(
  ([reference, status, createdOn, warehouse, totalLkr, awaitingReview], index) => ({
    id: `demo-po-${reference}`,
    reference: `PO-${reference}`,
    supplierId: suppliers[index % suppliers.length].id,
    warehouse: `${warehouse} Demo Warehouse`,
    status,
    createdOn,
    totalLkr,
    note: notes[status],
    outstanding: !['Received', 'Closed'].includes(status),
    awaitingReview,
    supplierReplyToReview: status === 'Ordered',
    receiptToReview: status === 'Partially Received',
  }),
)
export const dashboardData: DashboardData = {
  orders,
  suppliers,
  lowStockCandidates: Array.from({ length: 11 }, (_, index) => ({
    id: `demo-shortage-${index + 1}`,
    sku: `DEMO-${String(index + 1).padStart(3, '0')}`,
    location: ['Kelaniya Demo Warehouse', 'Kandy Demo Warehouse', 'Galle Demo Warehouse'][
      index % 3
    ],
  })),
}
