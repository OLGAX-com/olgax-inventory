import type { WarehouseException, WarehouseProduct } from '../../types/warehouseStaffTypes'
import { isWholeNumber } from '../../data/stockLookup.ts'

export const exceptionTypes = ['Damaged', 'Expired', 'Near Expiry'] as const

export type ExceptionDraft = {
  source: WarehouseException['source']
  type: (typeof exceptionTypes)[number]
  sku: string
  batch: string
  quantity: string
  expiryDate: string
  supplier: string
  note: string
}

export const emptyExceptionDraft: ExceptionDraft = {
  source: 'Stored stock',
  type: 'Expired',
  sku: '',
  batch: '',
  quantity: '',
  expiryDate: '',
  supplier: '',
  note: '',
}

export function exceptionDraftError(draft: ExceptionDraft, product?: WarehouseProduct): string {
  if (!product) return 'Select an inventory item.'
  if (!draft.batch.trim()) return 'Batch number is required.'
  if (!isWholeNumber(draft.quantity) || Number(draft.quantity) === 0)
    return 'Please enter a valid affected quantity.'
  if (!draft.note.trim()) return 'Message to warehouse manager is required.'
  return ''
}

export function toExceptionInput(draft: ExceptionDraft, product: WarehouseProduct) {
  return {
    sku: product.sku,
    product: product.name,
    type: draft.type,
    source: draft.source,
    qty: Number(draft.quantity),
    batch: draft.batch.trim(),
    note: draft.note.trim(),
    supplier: draft.supplier.trim(),
    expiryDate: draft.expiryDate,
    location: `${product.zone} / ${product.bin}`,
  }
}
