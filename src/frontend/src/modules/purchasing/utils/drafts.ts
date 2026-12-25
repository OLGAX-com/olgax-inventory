import type { DraftInput, PurchasingData } from '../types/domain.ts'
import { businessToday } from './businessDate.ts'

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
  if (typeof input.notes !== 'string' || input.notes.length > 2000)
    errors.notes = 'Use at most 2,000 characters.'
  if (
    typeof input.expectedOn !== 'string' ||
    (input.expectedOn !== '' &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(input.expectedOn) ||
        Number.isNaN(Date.parse(input.expectedOn)) ||
        new Date(input.expectedOn).toISOString().slice(0, 10) !== input.expectedOn))
  )
    errors.expectedOn = 'Enter a valid delivery date.'
  if (!Array.isArray(input.lines) || input.lines.length < 1 || input.lines.length > 50) {
    errors.lines = 'Add between 1 and 50 product lines.'
    return errors
  }
  const productIds = new Set<string>()
  input.lines.forEach((line, index) => {
    if (!data.products.some((product) => product.id === line.productId))
      errors[`lines.${index}.productId`] = 'Select a product.'
    if (productIds.has(line.productId))
      errors[`lines.${index}.productId`] = 'Use one line per product in this demo.'
    productIds.add(line.productId)
    if (
      !/^\d+$/.test(line.quantity) ||
      !Number.isSafeInteger(Number(line.quantity)) ||
      Number(line.quantity) < 1 ||
      Number(line.quantity) > 1000000
    )
      errors[`lines.${index}.quantity`] = 'Enter a whole quantity from 1 to 1,000,000.'
    if (typeof line.unitPriceLkr !== 'string' || priceToCents(line.unitPriceLkr) === null)
      errors[`lines.${index}.unitPriceLkr`] =
        'Enter a positive LKR price with up to 2 decimal places.'
  })
  if (!Object.keys(errors).length && draftSubtotal(input) === null)
    errors.lines = 'The demo subtotal is too large.'
  return errors
}

// These checks give quick feedback. PurchaseOrderService.cs applies the same rules again on the server.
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
  if (typeof input.notes !== 'string' || input.notes.length > 2000)
    errors.notes = 'Use at most 2,000 characters.'
  if (
    typeof input.expectedOn !== 'string' ||
    (input.expectedOn !== '' &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(input.expectedOn) ||
        Number.isNaN(Date.parse(input.expectedOn)) ||
        new Date(input.expectedOn).toISOString().slice(0, 10) !== input.expectedOn))
  )
    errors.expectedOn = 'Enter a valid delivery date.'
  // YYYY-MM-DD text sorts in date order, so no time zone conversion is needed.
  else if (input.expectedOn !== '' && input.expectedOn < today)
    errors.expectedOn = 'Expected delivery date cannot be in the past.'
  if (!Array.isArray(input.lines) || input.lines.length < 1 || input.lines.length > 50) {
    errors.lines = 'Add between 1 and 50 product lines.'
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
    if (
      !/^\d+$/.test(line.quantity) ||
      !Number.isSafeInteger(Number(line.quantity)) ||
      Number(line.quantity) < 1 ||
      Number(line.quantity) > 1_000_000
    )
      errors[`lines.${index}.quantity`] = 'Enter a whole quantity from 1 to 1,000,000.'
  })
  return errors
}
