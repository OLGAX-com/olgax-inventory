import { PurchasingApiError } from '../services/realPurchasingService.ts'
import type { DraftInput, PurchasingData, PurchasingRoute } from '../types/domain.ts'
import { DraftValidationError } from './drafts.ts'

/**
 * Builds the first form values: a copy of the selected draft, or a new draft filled from the page that
 * opened the form (a low-stock alert, an offer or a proposal).
 */
export function createDraftInput(data: PurchasingData, route: PurchasingRoute): DraftInput {
  const order = data.orders.find((item) => item.id === route.orderId)
  if (order)
    return {
      id: order.id,
      supplierId: order.supplierId,
      warehouseId: order.warehouseId,
      expectedOn: order.expectedOn,
      notes: order.notes,
      sourceReference: order.sourceReference,
      lines: order.lines.map((line) => ({
        productId: line.productId,
        quantity: String(line.quantity),
        unitPriceLkr: line.unitPriceLkr,
      })),
    }
  const offer = data.offers.find((item) => item.id === route.offerId)
  const proposal = data.proposals.find((item) => item.id === route.proposalId)
  const product = data.products.find(
    (item) => item.id === (offer?.productId ?? route.productId ?? proposal?.productId),
  )
  const source = proposal?.id ?? route.alertId
  return {
    supplierId: offer?.supplierId ?? route.supplierId ?? proposal?.supplierId ?? '',
    warehouseId: route.warehouseId ?? proposal?.warehouseId ?? '',
    expectedOn: '',
    notes: source
      ? `Prepared for review from ${source}. No proposal accepted and no order approved.`
      : '',
    sourceReference: source,
    lines: [
      {
        productId: product?.id ?? '',
        quantity: proposal?.quantity ? String(proposal.quantity) : '1',
        unitPriceLkr: offer?.unitPriceLkr ?? '',
      },
    ],
  }
}

/** Chooses the dialog text for a failed save, so only wrong input is called a validation problem. */
export function draftSaveFailure(error: unknown): {
  label: string
  title: string
  message: string
} {
  const message = error instanceof Error ? error.message : 'Could not save this draft.'
  const hasInvalidFields =
    error instanceof DraftValidationError ||
    (error instanceof PurchasingApiError && Object.keys(error.errors).length > 0)
  return hasInvalidFields
    ? { label: 'VALIDATION REQUIRED', title: 'Check the order details', message }
    : { label: 'DRAFT NOT SAVED', title: 'The draft could not be saved', message }
}
