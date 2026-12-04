import type { DraftInput, PurchasingData, PurchasingWorkspaceService, PurchaseOrder } from '../domain.ts'

type ReferenceChoices = {
  suppliers: { id: string; name: string; isActive: boolean }[]
  warehouses: { id: string; name: string; isActive: boolean }[]
  products: { id: string; code: string; name: string; unit: string; isActive: boolean }[]
  isDevelopmentSample: boolean
}
type DraftResponse = {
  id: string; reference: string; status: 'Draft'; supplier: { id: string; name: string }
  warehouse: { id: string; name: string }; expectedDeliveryDate: string | null; notes: string | null
  lines: { id: string; productId: string; productCode: string; productName: string; unit: string; quantity: number }[]
  createdAtUtc: string; updatedAtUtc: string; revision: number
}
type DraftRequest = {
  supplierId: string; warehouseId: string; expectedDeliveryDate: string | null; notes: string | null
  lines: { productId: string; quantity: number }[]
}

export class PurchasingApiError extends Error {
  readonly status: number
  readonly errors: Record<string, string[]>
  constructor(message: string, status: number, errors: Record<string, string[]> = {}) {
    super(message); this.name = 'PurchasingApiError'; this.status = status; this.errors = errors
  }
}

async function api<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api/purchasing/purchase-orders${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
    })
  } catch { throw new PurchasingApiError('The Purchasing API could not be reached. No demo data was loaded.', 0) }
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { title?: string; detail?: string; errors?: Record<string, string[]> }
    throw new PurchasingApiError(body.title ?? body.detail ?? `Purchasing request failed (${response.status}).`, response.status, body.errors ?? {})
  }
  if (response.status === 204) return undefined as T
  return await response.json() as T
}

function toPurchaseOrder(draft: DraftResponse): PurchaseOrder {
  const createdOn = draft.createdAtUtc.slice(0, 10)
  return {
    id: draft.id, reference: draft.reference, supplierId: draft.supplier.id, warehouse: draft.warehouse.name,
    warehouseId: draft.warehouse.id, status: 'Draft', createdOn, totalLkr: 0, note: draft.notes ?? '',
    outstanding: true, awaitingReview: false, supplierReplyToReview: false, receiptToReview: false,
    expectedOn: draft.expectedDeliveryDate ?? '', notes: draft.notes ?? '',
    lines: draft.lines.map(line => ({ productId: line.productId, quantity: line.quantity, unitPriceLkr: '', receivedQuantity: null })),
    history: [], supplierResponse: null, deliveries: [], origin: 'local',
  }
}

export function createRealPurchasingService(token: string): PurchasingWorkspaceService & {
  getReferenceChoices(): Promise<ReferenceChoices>
  getDraft(id: string): Promise<DraftResponse>
} {
  let choices: ReferenceChoices | null = null
  const revisions = new Map<string, number>()
  const getReferences = async () => { choices = await api<ReferenceChoices>(token, '/references'); return choices }
  const getDrafts = async () => api<DraftResponse[]>(token, '/drafts')
  const toRequest = (input: DraftInput): DraftRequest => ({
    supplierId: input.supplierId, warehouseId: input.warehouseId,
    expectedDeliveryDate: input.expectedOn || null, notes: input.notes.trim() || null,
    lines: input.lines.map(line => ({ productId: line.productId, quantity: Number(line.quantity) })),
  })
  const recordRevision = (draft: DraftResponse) => { revisions.set(draft.id, draft.revision); return toPurchaseOrder(draft) }
  return {
    async getReferenceChoices() { return choices ?? await getReferences() },
    async getDraft(id) { return api<DraftResponse>(token, `/drafts/${encodeURIComponent(id)}`) },
    async getWorkspace() {
      const [references, drafts] = await Promise.all([getReferences(), getDrafts()])
      const data: PurchasingData = {
        orders: drafts.map(recordRevision), suppliers: references.suppliers.filter(item => item.isActive),
        warehouses: references.warehouses.filter(item => item.isActive), products: references.products.filter(item => item.isActive)
          .map(item => ({ id: item.id, sku: item.code, name: item.name, unit: item.unit, category: '' })),
        offers: [], alerts: [], proposals: [], notifications: [], reviewNotes: {}, lowStockCandidates: [],
      }
      return { data, storageWarning: null }
    },
    async saveDraft(input) {
      const request = toRequest(input)
      const saved = input.id
        ? await api<DraftResponse>(token, `/drafts/${encodeURIComponent(input.id)}?revision=${revisions.get(input.id) ?? 0}`, { method: 'PUT', body: JSON.stringify(request) })
        : await api<DraftResponse>(token, '/drafts', { method: 'POST', body: JSON.stringify(request) })
      revisions.set(saved.id, saved.revision)
      return { order: toPurchaseOrder(saved), storageWarning: null }
    },
    async saveReviewNote() { throw new PurchasingApiError('Proposal review is not part of the P04 REAL pilot.', 501) },
    async resetDemoData() { throw new PurchasingApiError('Demo data reset is unavailable in REAL Mode.', 501) },
  }
}
