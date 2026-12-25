import type { AppMode } from '../../../app/config.ts'

export const orderStatuses = [
  'Draft',
  'Approved',
  'Ordered',
  'Partially Received',
  'Received',
  'Closed',
] as const
export type OrderStatus = (typeof orderStatuses)[number]
export type Theme = 'light' | 'dark'
export type PurchaseOrderSummary = {
  id: string
  reference: string
  supplierId: string
  warehouse: string
  status: OrderStatus
  createdOn: string
  totalLkr: number
  note: string
  // Explicit fixture classifications, not finalized business rules or permissions.
  outstanding: boolean
  awaitingReview: boolean
  supplierReplyToReview: boolean
  receiptToReview: boolean
}
export type SupplierSummary = { id: string; name: string }
export type DashboardData = {
  orders: PurchaseOrderSummary[]
  suppliers: SupplierSummary[]
  lowStockCandidates: { id: string; sku: string; location: string }[]
}
export type OrderFilters = { search: string; status: string; supplierId: string; month: string }
export interface PurchasingService {
  getDashboard(): Promise<DashboardData>
}
export type PurchasingMode = AppMode
