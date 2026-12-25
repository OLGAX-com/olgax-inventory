import { noteLimit } from '../../branch/services/branchRules.ts'

export type ExceptionDraft = {
  type: string
  sku: string
  batch: string
  quantity: string
  shelf: string
  expiry: string
  note: string
}

/** The texts on the screen and the matching record kinds of the API. */
export const exceptionTypes = {
  Damaged: 'Damage',
  Expired: 'Expiry',
  'Near Expiry': 'Near expiry',
} as const

export const priorities = ['High', 'Medium', 'Low']

const isPositiveWholeNumber = (value: string) =>
  Number.isInteger(Number(value)) && Number(value) > 0

/** The API has one note field, so batch, shelf and expiry date are written into the note. */
export function exceptionNote({ batch, shelf, expiry, note }: ExceptionDraft) {
  const place = shelf.trim() ? shelf.trim() + ': ' : ''
  return `Batch ${batch.trim()} · ${place}${note.trim()}${expiry ? ' Expiry: ' + expiry : ''}`
}

/** Returns the problem to show, or an empty text when the report can be sent. */
export function exceptionError(draft: ExceptionDraft) {
  if (!draft.sku) return 'Select a branch SKU.'
  if (!isPositiveWholeNumber(draft.quantity)) return 'Enter a valid affected quantity.'
  if (!draft.batch.trim() || !draft.note.trim()) return 'Batch and message are required.'
  if (exceptionNote(draft).length > noteLimit)
    return `The report is too long. Use up to ${noteLimit} characters in total.`
  return ''
}

/** Returns the problem to show, or an empty text when the stock request can be sent. */
export function stockRequestError(request: { sku: string; quantity: string; note: string }) {
  if (!request.sku) return 'Choose an active SKU.'
  if (!isPositiveWholeNumber(request.quantity))
    return 'Requested quantity must be a positive whole number.'
  if (!request.note.trim()) return 'Please enter a message for the Branch Manager.'
  return ''
}

/** Finds a product by its barcode or by its SKU in any letter case. */
export function findScannedProduct<T extends { barcode: string; sku: string }>(
  products: T[],
  code: string,
) {
  const value = code.trim()
  if (!value) return undefined
  return products.find(
    (product) => product.barcode === value || product.sku.toLowerCase() === value.toLowerCase(),
  )
}
