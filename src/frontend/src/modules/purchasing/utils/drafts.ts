import type { DraftInput, PurchasingData } from '../types/domain.ts'
import { businessToday } from './businessDate.ts'
import {
  MAX_NOTES_LENGTH,
  MAX_ORDER_LINES,
  MAX_QUANTITY,
  MIN_QUANTITY,
} from './purchaseOrderLimits.ts'

export class DraftValidationError extends Error {
  errors: Record<string, string>
  constructor(errors: Record<string, string>) {
    super('Check the draft details.')
    this.name = 'DraftValidationError'
    this.errors = errors
  }
}
export function priceToCents(value: string): number | null {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(value)) return null
  const [whole, fraction = ''] = value.split('.')
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return cents > 0 ? cents : null
}
export function draftSubtotal(input: DraftInput): number | null {
  let total = 0
  for (const line of input.lines) {
    const cents = priceToCents(line.unitPriceLkr)
    const quantity = Number(line.quantity)
    if (cents === null || !Number.isSafeInteger(quantity) || quantity <= 0) return null
    total += quantity * cents
    if (!Number.isSafeInteger(total)) return null
  }
  return input.lines.length ? total / 100 : null
}
/** True for a real calendar date in YYYY-MM-DD format, so 2026-02-31 is rejected. */
function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) return false
  return new Date(value).toISOString().slice(0, 10) === value
}

function isValidQuantity(value: string): boolean {
  const quantity = Number(value)
  return /^\d+$/.test(value) && quantity >= MIN_QUANTITY && quantity <= MAX_QUANTITY
}

const formatLimit = (value: number) => value.toLocaleString('en-US')
const notesMessage = `Use at most ${formatLimit(MAX_NOTES_LENGTH)} characters.`
const linesMessage = `Add between 1 and ${MAX_ORDER_LINES} product lines.`
const quantityMessage = `Enter a whole quantity from ${MIN_QUANTITY} to ${formatLimit(MAX_QUANTITY)}.`

const hasValidNotes = (input: DraftInput) =>
  typeof input.notes === 'string' && input.notes.length <= MAX_NOTES_LENGTH
const hasValidLineCount = (input: DraftInput) =>
  Array.isArray(input.lines) && input.lines.length >= 1 && input.lines.length <= MAX_ORDER_LINES
// The delivery date is optional, so an empty value is valid.
const hasValidDateFormat = (input: DraftInput) =>
  typeof input.expectedOn === 'string' &&
  (input.expectedOn === '' || isCalendarDate(input.expectedOn))

/** Checks a demo draft. Demo drafts are saved in the browser and also contain sample prices. */
export function validateDraft(input: DraftInput, data: PurchasingData): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!data.suppliers.some((supplier) => supplier.id === input.supplierId))
    errors.supplierId = 'Select a demo supplier.'
  if (!data.warehouses.some((warehouse) => warehouse.id === input.warehouseId))
    errors.warehouseId = 'Select a destination warehouse.'
  if (
    input.sourceReference !== undefined &&
    (typeof input.sourceReference !== 'string' || input.sourceReference.length > 100)
  )
    errors.sourceReference = 'Use at most 100 characters for the source reference.'
  if (!hasValidNotes(input)) errors.notes = notesMessage
  if (!hasValidDateFormat(input)) errors.expectedOn = 'Enter a valid delivery date.'
  if (!hasValidLineCount(input)) {
    errors.lines = linesMessage
    return errors
  }
  const productIds = new Set<string>()
  input.lines.forEach((line, index) => {
    if (!data.products.some((product) => product.id === line.productId))
      errors[`lines.${index}.productId`] = 'Select a product.'
    if (productIds.has(line.productId))
      errors[`lines.${index}.productId`] = 'Use one line per product in this demo.'
    productIds.add(line.productId)
    if (!isValidQuantity(line.quantity)) errors[`lines.${index}.quantity`] = quantityMessage
    if (typeof line.unitPriceLkr !== 'string' || priceToCents(line.unitPriceLkr) === null)
      errors[`lines.${index}.unitPriceLkr`] =
        'Enter a positive LKR price with up to 2 decimal places.'
  })
  if (!Object.keys(errors).length && draftSubtotal(input) === null)
    errors.lines = 'The demo subtotal is too large.'
  return errors
}

/**
 * Checks a real draft and returns one message for each invalid field.
 * This gives quick feedback only. PurchaseOrderValidator.cs applies the same rules again on the server.
 */
export function validateRealDraft(
  input: DraftInput,
  data: PurchasingData,
  today = businessToday(),
): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!data.suppliers.some((supplier) => supplier.id === input.supplierId))
    errors.supplierId = 'Select an available supplier.'
  if (!data.warehouses.some((warehouse) => warehouse.id === input.warehouseId))
    errors.warehouseId = 'Select an available warehouse.'
  if (!hasValidNotes(input)) errors.notes = notesMessage
  if (!hasValidDateFormat(input)) errors.expectedOn = 'Enter a valid delivery date.'
  // YYYY-MM-DD text sorts in date order, so no time zone conversion is needed.
  else if (input.expectedOn !== '' && input.expectedOn < today)
    errors.expectedOn = 'Expected delivery date cannot be in the past.'
  if (!hasValidLineCount(input)) {
    errors.lines = linesMessage
    return errors
  }
  const productIds = new Set<string>()
  input.lines.forEach((line, index) => {
    if (!data.products.some((product) => product.id === line.productId))
      errors[`lines.${index}.productId`] = 'Select an available product.'
    else if (productIds.has(line.productId))
      errors[`lines.${index}.productId`] =
        'This product is already in the order. Use one line for each product.'
    productIds.add(line.productId)
    if (!isValidQuantity(line.quantity)) errors[`lines.${index}.quantity`] = quantityMessage
  })
  return errors
}
