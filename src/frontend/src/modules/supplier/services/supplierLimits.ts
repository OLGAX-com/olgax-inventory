/** The largest values the API accepts. Keep in step with SupplierLimits.cs and SupplierContracts.cs. */
export const supplierLimits = {
  proposalLines: 50,
  noteLength: 500,
  messageLength: 2000,
  priceBelow: 1_000_000_000_000,
  availabilityBelow: 10_000_000_000_000,
} as const

/** Longest text for each field of a new product proposal. */
export const offerFieldLengths = {
  name: 160,
  sku: 80,
  category: 100,
  unit: 60,
  brand: 120,
  origin: 100,
  description: 2000,
  price: 18,
  moq: 9,
  stock: 9,
  lead: 140,
  shelf: 200,
  validity: 160,
  message: 1000,
} as const
