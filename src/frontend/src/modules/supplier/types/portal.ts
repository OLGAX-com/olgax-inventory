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
  updatedAt: string
  status: string
  version: number
}
type Line = { sku: string; product: string; unit: string; quantity: number }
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
  drafts:
    | { id: string; revision: number; reference: string; supplier: string; warehouse: string; lines: Line[] }[]
    | null
}
export type Portal = {
  data: Workspace
  busy: boolean
  error: string
  save: (path: string, body: object) => Promise<boolean>
  reload: () => void
  profile: (change: Partial<SupplierProfile>) => Promise<void>
  password: (currentPassword: string, newPassword: string) => Promise<void>
}
