// Limits shown and checked in the browser for draft orders. The server checks its own copy in
// PurchaseOrderLimits.cs. purchasing-limits.test.ts fails if they differ.
export const MAX_ORDER_LINES = 50
export const MIN_QUANTITY = 1
export const MAX_QUANTITY = 1_000_000
export const MAX_NOTES_LENGTH = 2000
