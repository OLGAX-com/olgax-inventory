import type { PurchasingData, PurchasingRoute } from '../types/domain.ts'
import { deliveryFixtures } from './fixtures.ts'
import type { DeliveryRecord, DeliveryTrackingService } from './types.ts'

const statusByKind = {
  transit: 'In Transit',
  damaged: 'Received · Damaged',
  expired: 'Received · Expired',
  accepted: 'Received · Accepted',
} as const

export function demoDeliveries(data: PurchasingData): DeliveryRecord[] {
  return deliveryFixtures.flatMap((fixture) => {
    const order = data.orders.find((item) => item.id === fixture.orderId)
    if (!order || order.origin !== 'fixture') return []
    const line = order.lines[0]
    const product = data.products.find((item) => item.id === line?.productId)
    if (!line || !product) return []
    const received = line.receivedQuantity
    const receipt =
      fixture.kind === 'transit' || received === null
        ? null
        : {
            received,
            accepted: received - fixture.damaged - fixture.expired,
            damaged: fixture.damaged,
            expired: fixture.expired,
            reference: `DEMO-GRN-${fixture.id.slice(4)}`,
            returnReference:
              fixture.damaged || fixture.expired ? `DEMO-RET-${fixture.id.slice(4)}` : null,
          }
    // This projection never changes the source PO, receipt quantity or price.
    return [
      {
        id: fixture.id,
        orderId: order.id,
        orderReference: order.reference,
        supplier:
          data.suppliers.find((item) => item.id === order.supplierId)?.name ??
          'Supplier not recorded',
        warehouse: order.warehouse,
        productId: product.id,
        product: product.name,
        shipped: line.quantity,
        unitPriceLkr: line.unitPriceLkr,
        status: statusByKind[fixture.kind],
        supplierStatus: fixture.kind === 'transit' ? 'In Transit' : 'Arrived at Warehouse',
        supplierReportedAt: `${order.createdOn}T14:00:00Z`,
        receipt,
        expectedArrival: order.expectedOn || null,
        carrierReference: null,
        invoice: fixture.invoice
          ? {
              id: fixture.invoice,
              issuedOn: order.createdOn,
              state: fixture.kind === 'damaged' ? 'Adjustment needed' : 'Awaiting review',
            }
          : null,
      } satisfies DeliveryRecord,
    ]
  })
}
export function createDeliveryService(mode: 'demo' | 'real'): DeliveryTrackingService {
  return {
    async getDeliveries(data) {
      if (mode !== 'demo')
        throw new Error(
          'Delivery tracking API is not connected. REAL mode does not use demo records.',
        )
      return demoDeliveries(data)
    },
  }
}
export function deliveryMetrics(records: DeliveryRecord[]) {
  return [
    records.length,
    records.filter((record) => record.status === 'In Transit').length,
    records.filter((record) => record.receipt !== null).length,
    records.filter((record) => record.invoice?.state === 'Awaiting review').length,
  ]
}
export function deliveryTone(record: DeliveryRecord) {
  if (!record.receipt) return 'transit'
  if (record.receipt.damaged) return 'damaged'
  return record.receipt.expired ? 'expired' : 'accepted'
}

export function receiptSummary(record: DeliveryRecord) {
  return record.receipt
    ? `${record.receipt.received} received · ${record.receipt.accepted} accepted`
    : 'Not yet received'
}
export function discrepancySummary({ receipt }: DeliveryRecord) {
  if (!receipt) return 'No warehouse receipt or inspection recorded.'
  if (receipt.damaged)
    return `${receipt.damaged} damaged units · ${receipt.returnReference}. Credit resolution is pending.`
  if (receipt.expired)
    return `${receipt.expired} expired units · ${receipt.returnReference}. Warehouse verifies accepted quantities.`
  return 'No damage or expiry recorded.'
}

/** The record that the user clicked, or the one named in the link, or the first record. */
export function findSelectedDelivery(
  records: DeliveryRecord[],
  clickedId: string | null,
  route: PurchasingRoute,
): DeliveryRecord | undefined {
  const deliveryId = clickedId ?? route.deliveryId
  if (deliveryId) return records.find((record) => record.id === deliveryId)
  if (route.orderId) return records.find((record) => record.orderId === route.orderId)
  return records[0]
}
