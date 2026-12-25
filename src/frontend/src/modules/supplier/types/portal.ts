export type SupplierProfile = {
  name: string
  username: string
  email: string
  company: string
  phone: string
  theme: 'light' | 'dark'
  notifications: boolean
  version: number
}
export type Offer = {
  name: string
  sku: string
  category: string
  unit: string
  brand: string
  origin: string
  description: string
  price: string
  moq: string
  stock: string
  lead: string
  shelf: string
  validity: string
  message: string
}
export type Proposal = {
  id: string
  contactId: string | null
  details: Offer
  lines?: ProposalLine[]
  updatedAt: string
  status: string
  version: number
}
export type ProposalLine = {
  productSkuId: string
  variantId: string | null
  sku: string
  product: string
  unit: string
  proposedOrderQuantity: number
  unitPrice: number
  minimumOrderQuantity: number
  availableQuantity: number | null
}
export type ProposalLineDraft = {
  productSkuId: string
  proposedOrderQuantity: string
  unitPrice: string
  minimumOrderQuantity: string
  availableQuantity: string
}
type Line = { sku: string; product: string; unit: string; quantity: number }
export type DeliveryNote = {
  id: string
  reference: string
  purchaseOrderReference: string
  issuedAt: string
  supplier: string
  warehouse: string
  lines: { sku: string; product: string; unit: string; quantity: number }[]
}
export type PortalOrder = {
  id: string
  reference: string
  supplier: string
  warehouse: string
  due: string | null
  issuedAt: string
  response: string
  shipment: string | null
  note: string
  version: number
  lines: (Line & { received: number; unitPrice: number })[]
  receipts: {
    reference: string
    date: string
    sku: string
    product: string
    received: number
    status: string
  }[]
  returns: {
    id: string
    product: string
    sku: string
    receipt: string
    reason: 'Damaged' | 'Expired'
    note: string
    quantity: number
    date: string
  }[]
  received: boolean
  invoicedAt: string | null
  total: number
  responses: string[]
  shipments: string[]
  canInvoice: boolean
  deliveryNotes: DeliveryNote[]
}
export type Workspace = {
  profile: SupplierProfile
  contacts: { id: string; username: string; name: string }[]
  events: {
    id: string
    contactId: string | null
    incoming: boolean
    kind: string
    reference: string
    status: string
    text: string
    at: string
    read: boolean
    dismissed: boolean
  }[]
  orders: PortalOrder[]
  proposals: Proposal[]
  opportunities: SupplierLowStockOpportunity[] | null
  drafts:
    | {
        id: string
        revision: number
        reference: string
        supplier: string
        warehouse: string
        lines: Line[]
      }[]
    | null
}
export type SupplierLowStockOpportunity = {
  id: string
  reference: string
  productSkuId: string
  variantId: string | null
  sku: string
  productName: string
  unitName: string
  requiredQuantity: number
  createdAtUtc: string
  status: 'Active'
}
export type SupplierOfferProduct = {
  productSkuId: string
  variantId: string | null
  sku: string
  productName: string
  unitId: string
  unitCode: string
  unitName: string
}
export type SupplierOffer = {
  id: string
  supplierId: string
  supplierName: string
  productSkuId: string
  sku: string
  productName: string
  unitId: string
  unitCode: string
  unitName: string
  currencyCode: 'LKR'
  unitPrice: number
  availableQuantity: number | null
  validUntilUtc: string | null
  status: 'Active' | 'Withdrawn'
  isExpired: boolean
  version: number
  revision: number
  createdAtUtc: string
  updatedAtUtc: string
}
export type SupplierOfferRevision = {
  revision: number
  productSkuId: string
  sku: string
  productName: string
  unitName: string
  currencyCode: 'LKR'
  unitPrice: number
  availableQuantity: number | null
  validUntilUtc: string | null
  status: 'Active' | 'Withdrawn'
  actorId: string
  actorName: string
  changedAtUtc: string
}
export type SupplierOfferPage = {
  items: SupplierOffer[]
  page: number
  pageSize: number
  total: number
}
export type Portal = {
  data: Workspace
  busy: boolean
  error: string
  save: (path: string, body: object) => Promise<boolean>
  reload: () => void
  profile: (change: Partial<SupplierProfile>) => Promise<void>
  password: (currentPassword: string, newPassword: string) => Promise<void>
  offerProducts: SupplierOfferProduct[]
  offers: SupplierOffer[]
  offersLoading: boolean
  offersError: string
  reloadOffers: () => void
  saveOffer: (
    input: {
      productSkuId: string
      unitPrice: number
      availableQuantity: number | null
      validUntilUtc: string | null
    },
    offer?: SupplierOffer,
  ) => Promise<boolean>
  withdrawOffer: (offer: SupplierOffer) => Promise<boolean>
  offerHistory: (id: string) => Promise<SupplierOfferRevision[]>
}
