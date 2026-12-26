import type { ReportPeriodDays } from '../utils/reportPeriods.ts'
import type { DashboardData, PurchaseOrderSummary } from './types.ts'

export type QueueFilter = 'review' | 'replies' | 'receipts'
export type ScreenId =
  'P01' | 'P02' | 'P03' | 'P04' | 'P05' | 'P06' | 'P07' | 'P08' | 'P09' | 'P10Settings' | 'P11'
export type PurchasingRoute = {
  screen: ScreenId
  section?: 'profile' | 'security'
  orderId?: string
  quotationId?: string
  deliveryId?: string
  productId?: string
  warehouseId?: string
  supplierId?: string
  offerId?: string
  proposalId?: string
  alertId?: string
  queue?: QueueFilter
}
export type Product = { id: string; sku: string; name: string; unit: string; category: string }
export type Warehouse = { id: string; name: string }
export type Offer = {
  id: string
  supplierId: string
  productId: string
  unitPriceLkr: string | null
  availableQuantity: number | null
  validUntil: string
  leadTimeNote: string
}
export type OrderLine = {
  productId: string
  quantity: number
  unitPriceLkr: string
  receivedQuantity: number | null
}
export type OrderEvent = { id: string; at: string; title: string; actor: string; note: string }
export type SupplierResponse = {
  status: 'Accepted' | 'Changes requested' | 'Rejected'
  at: string
  note: string
}
export type DeliveryEvent = {
  id: string
  at: string
  status: 'Out for Delivery' | 'Delayed' | 'Arrived at Warehouse' | 'Delivery Attempted'
  note: string
}
export type PurchaseOrder = PurchaseOrderSummary & {
  warehouseId: string
  expectedOn: string
  lines: OrderLine[]
  notes: string
  history: OrderEvent[]
  supplierResponse: SupplierResponse | null
  deliveries: DeliveryEvent[]
  origin: 'fixture' | 'local'
  sourceReference?: string
  createdAtUtc?: string
  updatedAtUtc?: string
  revision?: number
}
export type PurchaseOrderRevision = {
  id: string
  purchaseOrderId: string
  reference: string
  revision: number
  status: 'Draft'
  supplierId: string
  supplierName: string
  warehouseId: string
  warehouseName: string
  orderCreatedAtUtc: string
  expectedDeliveryDate: string | null
  notes: string | null
  changedByUsername: string
  changedAtUtc: string
  changes: string[]
  lines: {
    lineNumber: number
    productId: string
    productCode: string
    productName: string
    unit: string
    quantity: number
  }[]
}
export type PurchasingQuotationLine = {
  lineNumber: number
  productExternalId: string
  productCodeSnapshot: string
  productNameSnapshot: string
  unitSnapshot: string
  quotedQuantity: string
  unitPrice: string
  availableQuantity: string | null
}
export type PurchasingQuotation = {
  id: string
  reference: string
  supplierExternalId: string
  supplierNameSnapshot: string
  externalQuotationReference: string | null
  quotationDate: string
  validFrom: string | null
  validUntil: string | null
  currencyCode: string
  notes: string | null
  createdAtUtc: string
  updatedAtUtc: string
  revision: number
  lines: PurchasingQuotationLine[]
}
export type PurchasingQuotationHistory = Omit<
  PurchasingQuotation,
  'id' | 'reference' | 'createdAtUtc' | 'updatedAtUtc'
> & {
  changedByUsername: string
  changedAtUtc: string
}
export type SupplierPublishedOffer = {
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
export type SupplierPublishedOfferRevision = {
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
export type SupplierPublishedOfferPage = {
  items: SupplierPublishedOffer[]
  page: number
  pageSize: number
  total: number
}
export type PurchasingPreferences = {
  defaultScreen: 'P01' | 'P03' | 'P06' | 'P08'
  displayDensity: 'comfortable' | 'compact'
  defaultSearchText: string
  defaultReportPeriodDays: ReportPeriodDays
  notifyOnSupplierResponses: boolean
  notifyOnDeliveryUpdates: boolean
  notifyOnInvoiceUpdates: boolean
  updatedAtUtc: string | null
  revision: number
}
export type PurchasingPreferencesDraft = Omit<PurchasingPreferences, 'updatedAtUtc'>
export type PurchasingQuotationDraft = Omit<
  PurchasingQuotation,
  'id' | 'reference' | 'createdAtUtc' | 'updatedAtUtc' | 'revision' | 'lines'
> & {
  id?: string
  revision?: number
  lines: Omit<PurchasingQuotationLine, 'lineNumber'>[]
}
export type StockAlert = {
  id: string
  productId: string
  warehouseId: string
  severity: 'Critical' | 'Low' | 'Review'
  state: 'Active' | 'Reviewed'
  onHand: number
  reorderThreshold: number
  reserved: number | null
}
export type Proposal = {
  id: string
  source: 'Suggestion' | 'Supplier proposal'
  productId: string
  supplierId: string | null
  warehouseId: string
  quantity: number | null
  urgency: 'High' | 'Normal'
  state: 'Suggested' | 'Pending' | 'Under review'
  note: string
}
export type BuyerNotification = {
  id: string
  orderId: string
  kind: 'Supplier response' | 'Delivery' | 'Invoice'
  title: string
  body: string
  at: string
  documentReference?: string
}
export type PurchasingData = Omit<DashboardData, 'orders'> & {
  orders: PurchaseOrder[]
  products: Product[]
  warehouses: Warehouse[]
  offers: Offer[]
  alerts: StockAlert[]
  proposals: Proposal[]
  notifications: BuyerNotification[]
  reviewNotes: Record<string, string>
  referenceChoicesAvailable?: boolean
  referenceChoicesAreDevelopmentSample?: boolean
}
export type DraftInput = {
  id?: string
  supplierId: string
  warehouseId: string
  expectedOn: string
  notes: string
  lines: { productId: string; quantity: string; unitPriceLkr: string }[]
  sourceReference?: string
}
export type WorkspaceSnapshot = { data: PurchasingData; storageWarning: string | null }
export interface PurchasingWorkspaceService {
  getWorkspace(): Promise<WorkspaceSnapshot>
  saveDraft(input: DraftInput): Promise<{ order: PurchaseOrder; storageWarning: string | null }>
  saveReviewNote(proposalId: string, note: string): Promise<void>
  resetDemoData(): Promise<WorkspaceSnapshot>
  getRevisionHistory?(orderId: string): Promise<PurchaseOrderRevision[]>
  getQuotations?(filters?: {
    search?: string
    supplierId?: string
    productId?: string
    currency?: string
  }): Promise<PurchasingQuotation[]>
  getQuotation?(id: string): Promise<PurchasingQuotation>
  getQuotationHistory?(id: string): Promise<PurchasingQuotationHistory[]>
  saveQuotation?(input: PurchasingQuotationDraft): Promise<PurchasingQuotation>
  getSupplierOffers?(filters?: {
    productSkuId?: string
    supplierId?: string
    search?: string
    availableOnly?: boolean
    minPrice?: number
    maxPrice?: number
    page?: number
    pageSize?: number
  }): Promise<SupplierPublishedOfferPage>
  getSupplierOfferHistory?(id: string): Promise<SupplierPublishedOfferRevision[]>
  getPurchasingPreferences?(): Promise<PurchasingPreferences>
  savePurchasingPreferences?(input: PurchasingPreferencesDraft): Promise<PurchasingPreferences>
  getWarehouseReceipts?(): Promise<PurchasingWarehouseReceipt[]>
  getBranchRequests?(): Promise<BranchDemand[]>
  getStockPositions?(): Promise<PurchasingStockPosition[]>
  getReplenishmentRequests?(): Promise<PurchasingReplenishmentRequest[]>
  updateReplenishmentStatus?(
    id: string,
    status: 'In Progress' | 'Approved',
  ): Promise<PurchasingReplenishmentRequest>
  getRegularPurchases?(): Promise<PurchasingRegularPurchase[]>
  updateRegularPurchaseStatus?(
    id: string,
    status: 'In Progress' | 'Approved',
  ): Promise<PurchasingRegularPurchase>
}
export type PurchasingWarehouseReceipt = {
  id: string
  purchaseOrderId: string
  purchaseOrderReference: string
  receiptCode: string
  supplierNameRecorded: string
  status: string
  receivedAtUtc: string
  receivedBy: string
  lines: { sku: string; productName: string; orderedQuantity: number; receivedQuantity: number }[]
}
export type BranchDemand = {
  id: string
  branch: string
  warehouse: string
  createdUtc: string
  status: string
  lines: { sku: string; product: string; quantity: number }[]
}
export type PurchasingReplenishmentRequest = {
  id: string
  replenishmentCode: string
  warehouseCode: string
  warehouseName: string
  itemsSummary: string
  quantitiesSummary: string
  dateLabel: string
  purchasingOfficer: string
  status: string
  notes: string
  createdAtUtc: string
}
export type PurchasingRegularPurchase = {
  id: string
  scheduleCode: string
  warehouseCode: string
  warehouseName: string
  itemSku: string
  itemName: string
  quantity: number
  unit: string
  frequencyDays: number
  lastDeliveryStatus: string
  lastDeliveryDate: string
  purchasingOfficer: string
  purchasingStatus: string
  notes: string
  updatedAtUtc: string
}
export type PurchasingStockPosition = {
  id: string
  productId: string | null
  productName: string
  sku: string
  warehouseId: string | null
  warehouseName: string
  physicalQuantity: number
  reorderLevel: number
  unit: string
  status: 'Out of Stock' | 'Low Stock' | 'In Stock' | 'Quarantined'
  updatedAtUtc: string
}
export type LowStockSupplierChoice = { supplierId: string; supplierName: string }
export type LowStockOpportunity = {
  id: string
  reference: string
  productSkuId: string
  variantId: string | null
  sku: string
  productName: string
  unitName: string
  purchasingManagerId: string
  supplierId: string
  supplierName: string
  requiredQuantity: number
  createdAtUtc: string
  status: 'Active' | 'Withdrawn'
  version: number
}
export interface DemoStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}
