import type { StockLine } from '../types/branchTypes.ts'
import type { Entry, Stock } from '../real/branchApi.ts'

// These limits must match BranchLimits.cs in the API.
export const noteLimit = 1000
export const countReasonLimit = 500
export const warehouseRequestLineLimit = 100
export const messageSubjectLimit = 120
/** A message is saved as "subject: text" in one note, so both parts must fit together. */
export const messageTextLimit = noteLimit - messageSubjectLimit - ': '.length

const largestQuantity = 2_147_483_647
const dayInMilliseconds = 24 * 60 * 60 * 1000

/** Period choices in days for the reports and the history. */
export const reportPeriods = [7, 30, 90]

export const exceptionKinds = ['Damage', 'Expiry', 'Near expiry']

export const isException = (entry: Pick<Entry, 'kind'>) => exceptionKinds.includes(entry.kind)

/** An empty filter shows every exception. */
export const exceptionMatches = (entry: Entry, kind: string) => !kind || entry.kind === kind

export const isLowStock = (stock: Pick<Stock, 'quantity' | 'threshold'>) =>
  stock.quantity <= stock.threshold

export function stockStatus(stock: Pick<Stock, 'quantity' | 'threshold'>) {
  if (stock.quantity === 0) return 'Out of stock'
  return isLowStock(stock) ? 'Low stock' : 'Available'
}

/** Returns the problem to show, or an empty text when the count is valid. */
export function countError(quantity: string) {
  const count = Number(quantity)
  // Number('') is 0, so an empty field must be checked first.
  return quantity.trim() && Number.isInteger(count) && count >= 0 && count <= largestQuantity
    ? ''
    : 'Enter a valid non-negative whole number.'
}

export const emptyRequestLine: StockLine = { sku: '', name: '', quantity: 1 }

/** Returns the problem to show, or an empty text when the request can be sent. */
export function warehouseRequestError(lines: StockLine[]) {
  if (!lines.length) return 'Add at least one item to the request.'
  if (lines.length > warehouseRequestLineLimit)
    return `A request can have up to ${warehouseRequestLineLimit} items.`
  if (lines.some((line) => !line.sku || !Number.isInteger(line.quantity) || line.quantity < 1))
    return 'Please choose a valid item and a positive whole-number quantity for every row.'
  if (lines.reduce((sum, line) => sum + line.quantity, 0) > largestQuantity)
    return 'The total number of units is too large.'
  if (new Set(lines.map((line) => line.sku)).size !== lines.length)
    return 'Use each item only once in a request. Change its quantity instead.'
  return ''
}

/** Compares local calendar days, because the API sends UTC times. */
export const isToday = (utc: string, now = new Date()) =>
  new Date(utc).toDateString() === now.toDateString()

export const isWithinDays = (utc: string, days: number, now: number) =>
  Date.parse(utc) >= now - days * dayInMilliseconds
