import { supplierLimits } from './supplierLimits.ts'

export const OFFERS_PER_PAGE = 25

export type OfferForm = {
  productSkuId: string
  unitPrice: string
  availableQuantity: string
  validUntil: string
}

export const emptyOfferForm: OfferForm = {
  productSkuId: '',
  unitPrice: '',
  availableQuantity: '',
  validUntil: '',
}

/** Prices are in LKR with at most two decimal places. */
export const isValidPrice = (text: string) =>
  /^\d+(\.\d{1,2})?$/.test(text.trim()) &&
  Number(text) > 0 &&
  Number(text) < supplierLimits.priceBelow

/** The supplier may leave the availability empty when it is unknown. */
export const isValidAvailability = (text: string) =>
  text.trim() === '' ||
  (/^\d+(\.\d{1,3})?$/.test(text.trim()) && Number(text) < supplierLimits.availabilityBelow)

export function offerFormError(form: OfferForm) {
  return form.productSkuId &&
    isValidPrice(form.unitPrice) &&
    isValidAvailability(form.availableQuantity)
    ? ''
    : 'Enter an active SKU, a positive LKR price (up to 2 decimals), and optional nonnegative availability (up to 3 decimals).'
}

export function offerPages<T>(rows: T[], requestedPage: number) {
  const totalPages = Math.max(1, Math.ceil(rows.length / OFFERS_PER_PAGE))
  const page = Math.min(requestedPage, totalPages)
  const start = (page - 1) * OFFERS_PER_PAGE
  return {
    rows: rows.slice(start, start + OFFERS_PER_PAGE),
    page,
    totalPages,
    first: start + 1,
    last: Math.min(start + OFFERS_PER_PAGE, rows.length),
  }
}
