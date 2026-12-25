// Limits of the quotation form. The server checks its own copy in PurchasingQuotationLimits.cs.
// purchasing-limits.test.ts fails if they differ.
export const MAX_QUOTATION_LINES = 50
export const MAX_QUOTATION_NOTES_LENGTH = 2000
export const MAX_EXTERNAL_ID_LENGTH = 128
export const MAX_SUPPLIER_NAME_LENGTH = 160
export const CURRENCY_CODE_LENGTH = 3
// Smallest steps that the server stores: 3 decimals for quantities and 4 decimals for prices.
export const QUANTITY_STEP = '0.001'
export const UNIT_PRICE_STEP = '0.0001'
