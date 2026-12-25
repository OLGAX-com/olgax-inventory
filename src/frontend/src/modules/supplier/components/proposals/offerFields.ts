import type { Offer } from '../../types/portal'

/** The boxes of a new product proposal: field name, label and input type. A "*" marks a required field. */
export type OfferField = readonly [key: keyof Offer, label: string, type: 'text' | 'number']

export const productFields: OfferField[] = [
  ['name', 'PRODUCT NAME *', 'text'],
  ['sku', 'PRODUCT SKU', 'text'],
  ['category', 'PRODUCT CATEGORY *', 'text'],
  ['unit', 'UNIT OF MEASURE', 'text'],
  ['brand', 'BRAND / MANUFACTURER', 'text'],
  ['origin', 'COUNTRY OF ORIGIN', 'text'],
]

export const pricingFields: OfferField[] = [
  ['price', 'PROPOSED UNIT PRICE (LKR) *', 'number'],
  ['moq', 'MINIMUM ORDER QUANTITY *', 'number'],
  ['stock', 'AVAILABLE STOCK', 'number'],
  ['lead', 'LEAD TIME AFTER APPROVAL', 'text'],
  ['shelf', 'SHELF LIFE / STORAGE', 'text'],
  ['validity', 'PRICE VALIDITY', 'text'],
]
