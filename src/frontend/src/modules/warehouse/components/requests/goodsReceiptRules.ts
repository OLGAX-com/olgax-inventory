import type { InboundPurchaseOrderApi } from '../../../../services/api/warehouseApiTypes'

export type GoodsReceiptDraft = {
  reference: string
  supplierName: string
  sku: string
  quantity: string
}

export function outstandingQuantity(line: { orderedQty: number; receivedQty: number }) {
  return line.orderedQty - line.receivedQty
}

/** Fills the form from a purchase order, starting with its first line that is still open. */
export function draftFromOrder(
  order: InboundPurchaseOrderApi,
  current: GoodsReceiptDraft,
): GoodsReceiptDraft {
  const line = order.lines.find((item) => outstandingQuantity(item) > 0) ?? order.lines[0]
  return {
    reference: order.reference,
    supplierName: order.supplierName,
    sku: line ? line.productCode : current.sku,
    quantity: line ? String(Math.max(1, outstandingQuantity(line))) : current.quantity,
  }
}

/** A purchase order receipt cannot be larger than the quantity that is still outstanding. */
export function isValidGoodsReceipt(
  draft: GoodsReceiptDraft,
  order: InboundPurchaseOrderApi | undefined,
  openReplenishmentIds: string[],
): boolean {
  const quantity = Number(draft.quantity)
  const line = order?.lines.find((item) => item.productCode === draft.sku)
  const quantityAllowed = order
    ? line !== undefined && quantity <= outstandingQuantity(line)
    : openReplenishmentIds.includes(draft.reference.trim())

  return (
    quantityAllowed &&
    draft.supplierName.trim() !== '' &&
    draft.sku !== '' &&
    Number.isSafeInteger(quantity) &&
    quantity > 0
  )
}
