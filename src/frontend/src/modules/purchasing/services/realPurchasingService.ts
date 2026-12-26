import type {
  BranchDemand,
  LowStockOpportunity,
  LowStockSupplierChoice,
  PurchasingStockPosition,
  PurchasingRegularPurchase,
  PurchasingReplenishmentRequest,
  DraftInput,
  PurchaseOrder,
  PurchaseOrderRevision,
  PurchasingData,
  PurchasingPreferences,
  PurchasingPreferencesDraft,
  PurchasingQuotation,
  PurchasingQuotationDraft,
  PurchasingQuotationHistory,
  PurchasingWarehouseReceipt,
  PurchasingWorkspaceService,
  SupplierPublishedOfferPage,
  SupplierPublishedOfferRevision,
} from '../types/domain.ts'
import { readApiError, type FieldErrors } from '../../../services/api/apiErrors.ts'

type ReferenceChoices = {
  suppliers: { id: string; name: string; isActive: boolean }[]
  warehouses: { id: string; name: string; isActive: boolean }[]
  products: { id: string; code: string; name: string; unit: string; isActive: boolean }[]
  isDevelopmentSample: boolean
}
type DraftResponse = {
  id: string
  reference: string
  status: 'Draft'
  supplier: { id: string; name: string }
  warehouse: { id: string; name: string }
  expectedDeliveryDate: string | null
  notes: string | null
  lines: {
    id: string
    productId: string
    productCode: string
    productName: string
    unit: string
    quantity: number
  }[]
  createdAtUtc: string
  updatedAtUtc: string
  revision: number
}
type DraftRequest = {
  supplierId: string
  warehouseId: string
  expectedDeliveryDate: string | null
  notes: string | null
  lines: { productId: string; quantity: number }[]
}

export class PurchasingApiError extends Error {
  readonly status: number
  readonly errors: FieldErrors
  constructor(message: string, status: number, errors: FieldErrors = {}) {
    super(message)
    this.name = 'PurchasingApiError'
    this.status = status
    this.errors = errors
  }
}

async function apiAt<T>(
  token: string,
  base: string,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${base}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
    })
  } catch {
    throw new PurchasingApiError(
      'The Purchasing API could not be reached. No demo data was loaded.',
      0,
    )
  }
  if (!response.ok) {
    // The body can be empty or HTML, for example when a proxy answers instead of the API.
    const body: unknown = await response.json().catch(() => null)
    const { message, errors } = readApiError(response.status, body, 'Purchasing')
    throw new PurchasingApiError(message, response.status, errors)
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

async function api<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  return apiAt(token, '/api/purchasing/purchase-orders', path, init)
}

function toPurchaseOrder(draft: DraftResponse): PurchaseOrder {
  const createdOn = draft.createdAtUtc.slice(0, 10)
  return {
    id: draft.id,
    reference: draft.reference,
    supplierId: draft.supplier.id,
    warehouse: draft.warehouse.name,
    warehouseId: draft.warehouse.id,
    status: 'Draft',
    createdOn,
    totalLkr: 0,
    note: draft.notes ?? '',
    createdAtUtc: draft.createdAtUtc,
    updatedAtUtc: draft.updatedAtUtc,
    revision: draft.revision,
    outstanding: true,
    awaitingReview: false,
    supplierReplyToReview: false,
    receiptToReview: false,
    expectedOn: draft.expectedDeliveryDate ?? '',
    notes: draft.notes ?? '',
    lines: draft.lines.map((line) => ({
      productId: line.productId,
      quantity: line.quantity,
      unitPriceLkr: '',
      receivedQuantity: null,
    })),
    history: [],
    supplierResponse: null,
    deliveries: [],
    origin: 'local',
  }
}

export function createRealPurchasingService(token: string): PurchasingWorkspaceService & {
  getReferenceChoices(): Promise<ReferenceChoices>
  getDraft(id: string): Promise<DraftResponse>
  getRevisionHistory(id: string): Promise<PurchaseOrderRevision[]>
  getQuotations(filters?: {
    search?: string
    supplierId?: string
    productId?: string
    currency?: string
  }): Promise<PurchasingQuotation[]>
  getQuotation(id: string): Promise<PurchasingQuotation>
  getQuotationHistory(id: string): Promise<PurchasingQuotationHistory[]>
  saveQuotation(input: PurchasingQuotationDraft): Promise<PurchasingQuotation>
  getSupplierOffers(filters?: {
    productSkuId?: string
    supplierId?: string
    search?: string
    availableOnly?: boolean
    minPrice?: number
    maxPrice?: number
    page?: number
    pageSize?: number
  }): Promise<SupplierPublishedOfferPage>
  getSupplierOfferHistory(id: string): Promise<SupplierPublishedOfferRevision[]>
  getPurchasingPreferences(): Promise<PurchasingPreferences>
  savePurchasingPreferences(input: PurchasingPreferencesDraft): Promise<PurchasingPreferences>
  getEligibleLowStockSuppliers(productSkuId: string): Promise<LowStockSupplierChoice[]>
  getLowStockOpportunities(): Promise<LowStockOpportunity[]>
  shareLowStockOpportunity(input: {
    productSkuId: string
    supplierId: string
    requiredQuantity: number
  }): Promise<LowStockOpportunity>
  withdrawLowStockOpportunity(id: string): Promise<void>
} {
  let choices: ReferenceChoices | null = null
  // The revision that this browser last loaded for each draft. It is sent with every save, so the server
  // can answer 409 when another tab saved the draft in the meantime.
  const revisions = new Map<string, number>()
  const getReferences = async () => {
    choices = await api<ReferenceChoices>(token, '/references')
    return choices
  }
  const getDrafts = async () => api<DraftResponse[]>(token, '/drafts')
  const toRequest = (input: DraftInput): DraftRequest => ({
    supplierId: input.supplierId,
    warehouseId: input.warehouseId,
    expectedDeliveryDate: input.expectedOn || null,
    notes: input.notes.trim() || null,
    lines: input.lines.map((line) => ({
      productId: line.productId,
      quantity: Number(line.quantity),
    })),
  })
  const recordRevision = (draft: DraftResponse) => {
    revisions.set(draft.id, draft.revision)
    return toPurchaseOrder(draft)
  }
  return {
    async getReferenceChoices() {
      return choices ?? (await getReferences())
    },
    async getDraft(id) {
      return api<DraftResponse>(token, `/drafts/${encodeURIComponent(id)}`)
    },
    async getRevisionHistory(id) {
      return api<PurchaseOrderRevision[]>(token, `/drafts/${encodeURIComponent(id)}/revisions`)
    },
    async getQuotations(filters = {}) {
      const query = new URLSearchParams()
      for (const [key, value] of Object.entries(filters))
        if (value?.trim()) query.set(key, value.trim())
      return apiAt<PurchasingQuotation[]>(
        token,
        '/api/purchasing/quotations',
        `${query.size ? `?${query}` : ''}`,
      )
    },
    async getQuotation(id) {
      return apiAt<PurchasingQuotation>(
        token,
        '/api/purchasing/quotations',
        `/${encodeURIComponent(id)}`,
      )
    },
    async getQuotationHistory(id) {
      return apiAt<PurchasingQuotationHistory[]>(
        token,
        '/api/purchasing/quotations',
        `/${encodeURIComponent(id)}/history`,
      )
    },
    async getSupplierOffers(filters = {}) {
      const query = new URLSearchParams()
      if (filters.productSkuId) query.set('productSkuId', filters.productSkuId)
      if (filters.supplierId) query.set('supplierId', filters.supplierId)
      if (filters.search?.trim()) query.set('search', filters.search.trim())
      if (filters.availableOnly) query.set('availableOnly', 'true')
      if (filters.minPrice != null) query.set('minPrice', String(filters.minPrice))
      if (filters.maxPrice != null) query.set('maxPrice', String(filters.maxPrice))
      query.set('page', String(filters.page ?? 1))
      query.set('pageSize', String(filters.pageSize ?? 25))
      return apiAt<SupplierPublishedOfferPage>(
        token,
        '/api/purchasing/supplier-offers',
        `?${query}`,
      )
    },
    async getSupplierOfferHistory(id) {
      return apiAt<SupplierPublishedOfferRevision[]>(
        token,
        '/api/purchasing/supplier-offers',
        `/${encodeURIComponent(id)}/history`,
      )
    },
    async getPurchasingPreferences() {
      return apiAt<PurchasingPreferences>(token, '/api/purchasing/preferences', '')
    },
    async savePurchasingPreferences(input) {
      return apiAt<PurchasingPreferences>(token, '/api/purchasing/preferences', '', {
        method: 'PUT',
        body: JSON.stringify(input),
      })
    },
    getStockPositions: () => api<PurchasingStockPosition[]>(token, '/stock-positions'),
    getEligibleLowStockSuppliers: (productSkuId: string) =>
      apiAt<LowStockSupplierChoice[]>(
        token,
        '/api/purchasing/low-stock-opportunities',
        `/eligible-suppliers?productSkuId=${encodeURIComponent(productSkuId)}`,
      ),
    getLowStockOpportunities: () =>
      apiAt<LowStockOpportunity[]>(token, '/api/purchasing/low-stock-opportunities', ''),
    shareLowStockOpportunity: (input: {
      productSkuId: string
      supplierId: string
      requiredQuantity: number
    }) =>
      apiAt<LowStockOpportunity>(token, '/api/purchasing/low-stock-opportunities', '', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    async withdrawLowStockOpportunity(id: string) {
      await apiAt<void>(
        token,
        '/api/purchasing/low-stock-opportunities',
        `/${encodeURIComponent(id)}/withdraw`,
        { method: 'POST' },
      )
    },
    getBranchRequests: () => api<BranchDemand[]>(token, '/branch-requests'),
    getReplenishmentRequests: () =>
      api<PurchasingReplenishmentRequest[]>(token, '/replenishment-requests'),
    updateReplenishmentStatus: (id, status) =>
      api<PurchasingReplenishmentRequest>(
        token,
        `/replenishment-requests/${encodeURIComponent(id)}/status`,
        { method: 'POST', body: JSON.stringify({ status }) },
      ),
    getRegularPurchases: () =>
      api<PurchasingRegularPurchase[]>(token, '/regular-purchases'),
    updateRegularPurchaseStatus: (id, status) =>
      api<PurchasingRegularPurchase>(
        token,
        `/regular-purchases/${encodeURIComponent(id)}/status`,
        { method: 'POST', body: JSON.stringify({ status }) },
      ),
    async getWarehouseReceipts() {
      return api<PurchasingWarehouseReceipt[]>(token, '/receipts')
    },
    async saveQuotation(input) {
      const body = JSON.stringify({
        supplierExternalId: input.supplierExternalId,
        supplierNameSnapshot: input.supplierNameSnapshot,
        externalQuotationReference: input.externalQuotationReference || null,
        quotationDate: input.quotationDate,
        validFrom: input.validFrom || null,
        validUntil: input.validUntil || null,
        currencyCode: input.currencyCode,
        notes: input.notes || null,
        lines: input.lines.map((line) => ({
          productExternalId: line.productExternalId,
          productCodeSnapshot: line.productCodeSnapshot,
          productNameSnapshot: line.productNameSnapshot,
          unitSnapshot: line.unitSnapshot,
          quotedQuantity: line.quotedQuantity,
          unitPrice: line.unitPrice,
          availableQuantity: line.availableQuantity,
        })),
      })
      if (input.id)
        return apiAt<PurchasingQuotation>(
          token,
          '/api/purchasing/quotations',
          `/${encodeURIComponent(input.id)}?revision=${input.revision ?? 0}`,
          { method: 'PUT', body },
        )
      return apiAt<PurchasingQuotation>(token, '/api/purchasing/quotations', '', {
        method: 'POST',
        body,
      })
    },
    async getWorkspace() {
      const [draftResult, referenceResult] = await Promise.allSettled([
        getDrafts(),
        getReferences(),
      ])
      if (draftResult.status === 'rejected') throw draftResult.reason
      const drafts = draftResult.value
      const references =
        referenceResult.status === 'fulfilled'
          ? referenceResult.value
          : { suppliers: [], warehouses: [], products: [], isDevelopmentSample: false }
      const orders = drafts.map(recordRevision)
      const suppliers = new Map(
        references.suppliers.map((item) => [item.id, { id: item.id, name: item.name }]),
      )
      const warehouses = new Map(
        references.warehouses.map((item) => [item.id, { id: item.id, name: item.name }]),
      )
      const products = new Map(
        references.products.map((item) => [
          item.id,
          { id: item.id, sku: item.code, name: item.name, unit: item.unit, category: '' },
        ]),
      )
      for (const draft of drafts) {
        if (!suppliers.has(draft.supplier.id))
          suppliers.set(draft.supplier.id, { id: draft.supplier.id, name: draft.supplier.name })
        if (!warehouses.has(draft.warehouse.id))
          warehouses.set(draft.warehouse.id, { id: draft.warehouse.id, name: draft.warehouse.name })
        for (const line of draft.lines)
          if (!products.has(line.productId))
            products.set(line.productId, {
              id: line.productId,
              sku: line.productCode,
              name: line.productName,
              unit: line.unit,
              category: '',
            })
      }
      const data: PurchasingData = {
        orders,
        suppliers: [...suppliers.values()],
        warehouses: [...warehouses.values()],
        products: [...products.values()],
        offers: [],
        alerts: [],
        proposals: [],
        notifications: [],
        reviewNotes: {},
        lowStockCandidates: [],
        referenceChoicesAvailable: referenceResult.status === 'fulfilled',
        referenceChoicesAreDevelopmentSample:
          referenceResult.status === 'fulfilled' && references.isDevelopmentSample,
      }
      return { data, storageWarning: null }
    },
    async saveDraft(input) {
      const request = toRequest(input)
      const saved = input.id
        ? await api<DraftResponse>(
            token,
            `/drafts/${encodeURIComponent(input.id)}?revision=${revisions.get(input.id) ?? 0}`,
            { method: 'PUT', body: JSON.stringify(request) },
          )
        : await api<DraftResponse>(token, '/drafts', {
            method: 'POST',
            body: JSON.stringify(request),
          })
      revisions.set(saved.id, saved.revision)
      return { order: toPurchaseOrder(saved), storageWarning: null }
    },
    async saveReviewNote() {
      throw new PurchasingApiError('Review notes are available in demo mode only.', 501)
    },
    async resetDemoData() {
      throw new PurchasingApiError('Demo data can be reset in demo mode only.', 501)
    },
  }
}
