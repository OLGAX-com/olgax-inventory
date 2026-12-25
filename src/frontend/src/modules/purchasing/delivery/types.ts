import type { PurchasingData } from '../types/domain.ts'

export type DeliveryStatus =
  | 'In Transit'
  | 'Received · Damaged'
  | 'Received · Accepted'
  | 'Received · Expired'
export type WarehouseReceipt = {
  received: number
  accepted: number
  damaged: number
  expired: number
  reference: string
  returnReference: string | null
}
export type DeliveryRecord = {
  id: string
  orderId: string
  orderReference: string
  supplier: string
  warehouse: string
  productId: string
  product: string
  shipped: number
  unitPriceLkr: string
  status: DeliveryStatus
  supplierStatus: string
  supplierReportedAt: string
  receipt: WarehouseReceipt | null
  expectedArrival: string | null
  carrierReference: string | null
  invoice: { id: string; issuedOn: string; state: 'Awaiting review' | 'Adjustment needed' } | null
}
export interface DeliveryTrackingService {
  getDeliveries(data: PurchasingData): Promise<DeliveryRecord[]>
}
