import type {
  DemoStorage,
  DraftInput,
  PurchaseOrder,
  PurchasingData,
  PurchasingWorkspaceService,
  WorkspaceSnapshot,
} from '../types/domain.ts'
import type { PurchasingMode } from '../types/types.ts'
import { MAX_NOTES_LENGTH } from '../utils/purchaseOrderLimits.ts'
import { workspaceData } from '../data/mocks/workspaceData.ts'
import { DraftValidationError, draftSubtotal, validateDraft } from '../utils/drafts.ts'

export const PURCHASING_STORAGE_KEY = 'aurevix.purchasing.demo.v1'
type StoredDraft = {
  id: string
  reference: string
  createdAt: string
  updatedAt: string
  input: DraftInput
}
type Envelope = { version: 1; drafts: StoredDraft[]; reviewNotes: Record<string, string> }
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
function validDate(value: unknown): value is string {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(value) ||
    !Number.isFinite(Date.parse(value))
  )
    return false
  return (
    new Date(value).toISOString() === (value.includes('.') ? value : value.replace('Z', '.000Z'))
  )
}
function validInput(value: unknown): value is DraftInput {
  return (
    record(value) &&
    ['supplierId', 'warehouseId', 'expectedOn', 'notes'].every(
      (key) => typeof value[key] === 'string',
    ) &&
    (value.sourceReference === undefined ||
      (typeof value.sourceReference === 'string' && value.sourceReference.length <= 100)) &&
    Array.isArray(value.lines) &&
    value.lines.every(
      (line) =>
        record(line) &&
        ['productId', 'quantity', 'unitPriceLkr'].every((key) => typeof line[key] === 'string'),
    )
  )
}
function validEnvelope(value: unknown): value is Envelope {
  if (
    !record(value) ||
    value.version !== 1 ||
    !Array.isArray(value.drafts) ||
    value.drafts.length > 100 ||
    !record(value.reviewNotes)
  )
    return false
  const ids = new Set<string>()
  const references = new Set<string>()
  for (const draft of value.drafts) {
    if (
      !record(draft) ||
      typeof draft.id !== 'string' ||
      typeof draft.reference !== 'string' ||
      !validDate(draft.createdAt) ||
      !validDate(draft.updatedAt) ||
      !validInput(draft.input)
    )
      return false
    const fixture = workspaceData.orders.find((order) => order.id === draft.id)
    if (
      fixture
        ? fixture.status !== 'Draft' || fixture.reference !== draft.reference
        : !/^local-po-[a-f0-9-]{36}$/.test(draft.id) || !/^DEMO-[A-F0-9]{8}$/.test(draft.reference)
    )
      return false
    if (
      ids.has(draft.id) ||
      references.has(draft.reference) ||
      Object.keys(validateDraft(draft.input, workspaceData)).length
    )
      return false
    ids.add(draft.id)
    references.add(draft.reference)
  }
  return Object.entries(value.reviewNotes).every(
    ([id, note]) =>
      workspaceData.proposals.some((proposal) => proposal.id === id) &&
      typeof note === 'string' &&
      note.length <= MAX_NOTES_LENGTH,
  )
}
function materialize(draft: StoredDraft): PurchaseOrder {
  const input = draft.input
  const warehouse = workspaceData.warehouses.find((item) => item.id === input.warehouseId)!
  return {
    id: draft.id,
    reference: draft.reference,
    supplierId: input.supplierId,
    warehouse: warehouse.name,
    warehouseId: warehouse.id,
    status: 'Draft',
    createdOn: draft.createdAt.slice(0, 10),
    totalLkr: draftSubtotal(input)!,
    note: 'Local demo draft - line subtotal only',
    outstanding: true,
    awaitingReview: true,
    supplierReplyToReview: false,
    receiptToReview: false,
    expectedOn: input.expectedOn,
    notes: input.notes,
    origin: 'local',
    sourceReference: input.sourceReference,
    lines: input.lines.map((line) => ({
      productId: line.productId,
      quantity: Number(line.quantity),
      unitPriceLkr: line.unitPriceLkr,
      receivedQuantity: null,
    })),
    history: [
      {
        id: `${draft.id}-created`,
        at: draft.createdAt,
        title: 'Draft saved locally',
        actor: 'Demo Purchasing Manager',
        note: 'Simulated browser draft; no approval or issuing.',
      },
      ...(draft.updatedAt !== draft.createdAt
        ? [
            {
              id: `${draft.id}-updated`,
              at: draft.updatedAt,
              title: 'Draft updated locally',
              actor: 'Demo Purchasing Manager',
              note: 'Local edit only.',
            },
          ]
        : []),
    ],
    supplierResponse: null,
    deliveries: [],
  }
}
export function createDemoWorkspaceService(
  storageProvider: () => DemoStorage = () => window.localStorage,
): PurchasingWorkspaceService {
  let envelope: Envelope = { version: 1, drafts: [], reviewNotes: {} }
  let initialized = false
  let blockedPersistence = false
  let warning: string | null = null
  function initialize() {
    if (initialized) return
    initialized = true
    try {
      const raw = storageProvider().getItem(PURCHASING_STORAGE_KEY)
      if (raw === null) return
      let value: unknown
      try {
        value = JSON.parse(raw)
      } catch {
        value = null
      }
      if (!validEnvelope(value)) {
        blockedPersistence = true
        warning =
          'Saved Purchasing demo data is invalid or from another version. It was not loaded. Reset Demo Data to clear it; current changes will remain in memory.'
        return
      }
      envelope = value
    } catch {
      blockedPersistence = true
      warning = 'Browser storage is unavailable. Changes will last only for this session.'
    }
  }
  function persist(next: Envelope) {
    envelope = next
    if (blockedPersistence) return
    try {
      storageProvider().setItem(PURCHASING_STORAGE_KEY, JSON.stringify(next))
      warning = null
    } catch {
      warning = 'Could not save to browser storage. Changes will last only for this session.'
    }
  }
  function snapshot(): WorkspaceSnapshot {
    initialize()
    const data: PurchasingData = structuredClone(workspaceData)
    const drafts = envelope.drafts.map(materialize)
    data.orders = [
      ...drafts.filter((draft) => !data.orders.some((order) => order.id === draft.id)),
      ...data.orders.map((order) => drafts.find((draft) => draft.id === order.id) ?? order),
    ]
    data.reviewNotes = structuredClone(envelope.reviewNotes)
    return { data, storageWarning: warning }
  }
  return {
    async getWorkspace() {
      return snapshot()
    },
    async saveDraft(input) {
      const data = snapshot().data
      const errors = validateDraft(input, data)
      if (Object.keys(errors).length) throw new DraftValidationError(errors)
      const existing = input.id ? data.orders.find((order) => order.id === input.id) : undefined
      if (input.id && (!existing || existing.status !== 'Draft'))
        throw new Error('Only existing Draft records can be edited in this demo.')
      const stored = envelope.drafts.find((draft) => draft.id === input.id)
      if (!stored && envelope.drafts.length >= 100)
        throw new Error('The demo supports up to 100 saved drafts. Reset demo data to start again.')
      const unique = crypto.randomUUID()
      const now = new Date().toISOString()
      const draft: StoredDraft = {
        id: existing?.id ?? `local-po-${unique}`,
        reference: existing?.reference ?? `DEMO-${unique.slice(0, 8).toUpperCase()}`,
        createdAt: stored?.createdAt ?? (existing ? `${existing.createdOn}T09:00:00Z` : now),
        updatedAt: now,
        input: structuredClone(input),
      }
      persist({
        ...envelope,
        drafts: [draft, ...envelope.drafts.filter((item) => item.id !== draft.id)],
      })
      return { order: materialize(draft), storageWarning: warning }
    },
    async saveReviewNote(proposalId, note) {
      initialize()
      if (
        !workspaceData.proposals.some((proposal) => proposal.id === proposalId) ||
        note.length > MAX_NOTES_LENGTH
      )
        throw new Error('Invalid proposal note.')
      persist({ ...envelope, reviewNotes: { ...envelope.reviewNotes, [proposalId]: note } })
    },
    async resetDemoData() {
      initialized = true
      blockedPersistence = false
      envelope = { version: 1, drafts: [], reviewNotes: {} }
      try {
        storageProvider().removeItem(PURCHASING_STORAGE_KEY)
        warning = null
      } catch {
        blockedPersistence = true
        warning =
          'The current session was reset, but browser storage could not be cleared. Older drafts may return after reload.'
      }
      return snapshot()
    },
  }
}
export function createWorkspaceService(
  mode: PurchasingMode,
  storageProvider?: () => DemoStorage,
): PurchasingWorkspaceService {
  if (mode === 'demo') return createDemoWorkspaceService(storageProvider)
  const unavailable = async (): Promise<never> => {
    throw new Error('Purchasing API is not connected. No demo data is used in REAL mode.')
  }
  return {
    getWorkspace: unavailable,
    saveDraft: unavailable,
    saveReviewNote: unavailable,
    resetDemoData: unavailable,
  }
}
