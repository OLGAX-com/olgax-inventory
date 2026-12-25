import type { DeliveryNote, PortalOrder, SupplierLowStockOpportunity } from '../types/portal'

export function proposalOpportunityDefaults(opportunity?: SupplierLowStockOpportunity | null) {
  return opportunity
    ? {
        proposalType: 'catalogue' as const,
        lineSkuId: opportunity.productSkuId,
        lineQuantity: String(opportunity.requiredQuantity),
        notice: `Requirement ${opportunity.reference} is preselected. Enter your unit price and minimum order quantity to add a proposal line; nothing has been sent.`,
      }
    : { proposalType: 'new-product' as const, lineSkuId: '', lineQuantity: '1', notice: '' }
}

export function offerPageForSearch(search: string, pageState: { search: string; page: number }) {
  return pageState.search === search ? pageState.page : 1
}

export function remainingDeliveryQuantity(ordered: number, notes: DeliveryNote[], sku: string) {
  const documented = notes
    .flatMap((note) => note.lines)
    .filter((line) => line.sku === sku)
    .reduce((sum, line) => sum + line.quantity, 0)
  return ordered - documented
}

/** Delivery notes can be added until the warehouse receives goods or every quantity is documented. */
export const needsDeliveryNote = (order: PortalOrder) =>
  order.response === 'Accepted' &&
  !order.receipts.length &&
  order.lines.some(
    (line) => remainingDeliveryQuantity(line.quantity, order.deliveryNotes, line.sku) > 0,
  )

export function validateDeliveryQuantity(
  value: string | number,
  remaining: number,
): string | undefined {
  const quantity =
    typeof value === 'number' ? value : value.trim() === '' ? Number.NaN : Number(value)
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > remaining) {
    return remaining > 0
      ? `Enter a whole quantity from 1 to ${remaining}.`
      : 'No quantity remains for this order line.'
  }
  return undefined
}

export function deliveryNoteSubmission(
  order: Pick<PortalOrder, 'lines' | 'deliveryNotes'>,
  entered: Record<string, string>,
) {
  const errors: Record<string, string> = {}
  const lines = order.lines.flatMap((line) => {
    const remaining = remainingDeliveryQuantity(line.quantity, order.deliveryNotes, line.sku)
    if (remaining <= 0) return []
    const raw = entered[line.sku] ?? String(remaining)
    const error = validateDeliveryQuantity(raw, remaining)
    if (error) errors[line.sku] = error
    const quantity = raw.trim() === '' ? Number.NaN : Number(raw)
    return Number.isInteger(quantity) && quantity > 0 ? [{ sku: line.sku, quantity }] : []
  })
  return { errors, lines, valid: Object.keys(errors).length === 0 && lines.length > 0 }
}

export function invoiceDocumentLines(order: Pick<PortalOrder, 'lines'>) {
  return order.lines.map((line) => ({
    product: line.product,
    sku: line.sku,
    unit: line.unit,
    quantity: line.quantity,
    received: line.received,
    unitPrice: line.unitPrice,
    lineTotal: line.quantity * line.unitPrice,
  }))
}

export function receivedQuantitySummary(order: Pick<PortalOrder, 'lines'>) {
  return order.lines.map((line) => `${line.received} ${line.unit}`).join(' + ')
}

export function offerCurrentDisplayStatus(status: 'Active' | 'Withdrawn', expired: boolean) {
  return status === 'Withdrawn' ? 'Withdrawn' : expired ? 'Expired' : 'Active'
}

export function offerRevisionLabel(
  revision: number,
  currentRevision: number,
  recordedStatus: string,
  currentEffectiveStatus: string,
) {
  return revision === currentRevision
    ? `Current revision · Effective status: ${currentEffectiveStatus} · Recorded status: ${recordedStatus}`
    : `Historical revision · Recorded status: ${recordedStatus}`
}
