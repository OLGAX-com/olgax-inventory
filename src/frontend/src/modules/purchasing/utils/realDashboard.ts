import type { PurchasingData, PurchaseOrder } from '../types/domain'
import type { OrderFilters } from '../types/types'
import type { PortalOrder, Workspace } from '../../supplier/types/portal'
import { dashboard, formatCount, match, stage } from '../../supplier/services/presentation.ts'

export function filterRealDrafts(
  data: PurchasingData,
  search: string,
  supplierId = '',
): PurchaseOrder[] {
  const term = search.trim().toLocaleLowerCase()
  return data.orders.filter(
    (order) =>
      order.status === 'Draft' &&
      (!supplierId || order.supplierId === supplierId) &&
      (!term ||
        [order.reference, supplierName(data, order.supplierId), order.warehouse, order.notes].some(
          (value) => value.toLocaleLowerCase().includes(term),
        )),
  )
}

export function getRealDraftMetrics(data: PurchasingData) {
  const drafts = data.orders.filter((order) => order.status === 'Draft')
  return {
    draftCount: drafts.length,
    lineCount: drafts.reduce((sum, order) => sum + order.lines.length, 0),
    supplierCount: new Set(drafts.map((order) => order.supplierId)).size,
  }
}

/** Every total is undefined until the supplier workspace is loaded. */
export function getWorkspaceCounts(workspace?: Workspace) {
  const orders = workspace?.orders
  return {
    openOrders: workspace && dashboard(workspace, '').open,
    pendingProposals: workspace?.proposals.filter(
      (proposal) => proposal.status === 'Pending review',
    ).length,
    partlyReceived: orders?.filter((order) => stage(order) === 'Partially received').length,
    supplierReplies: orders?.filter((order) => order.response !== 'Awaiting reply').length,
    pendingReceipts: orders?.filter((order) => order.shipment && !order.received).length,
  }
}

/** A dash means "not loaded yet", so it is never mistaken for zero. */
export const countLabel = (value: number | undefined) =>
  value === undefined ? '—' : formatCount(value)

export type DashboardRow = {
  id: string
  reference: string
  supplierId: string
  supplierName: string
  status: string
  issued: boolean
  date: string
  note: string
  /** Extra text that the search box also checks. */
  keywords: string[]
}

/** Joins issued orders and saved drafts into one list, newest first. An issued draft appears once. */
export function getDashboardRows(data: PurchasingData, issued: PortalOrder[]): DashboardRow[] {
  const draftsById = new Map(data.orders.map((order) => [order.id, order]))
  const issuedIds = new Set(issued.map((order) => order.id))
  const issuedRows = issued.map((order) => ({
    id: order.id,
    reference: order.reference,
    supplierId:
      draftsById.get(order.id)?.supplierId ??
      data.suppliers.find((supplier) => supplier.name === order.supplier)?.id ??
      'supplier-' + order.supplier,
    supplierName: order.supplier,
    status: stage(order),
    issued: true,
    date: order.issuedAt,
    note: [order.warehouse, order.response, order.shipment].filter(Boolean).join(' · '),
    keywords: [
      ...order.lines.flatMap((line) => [line.sku, line.product]),
      ...order.receipts.map((receipt) => receipt.reference),
    ],
  }))
  const draftRows = data.orders
    .filter((draft) => !issuedIds.has(draft.id))
    .map((draft) => ({
      id: draft.id,
      reference: draft.reference,
      supplierId: draft.supplierId,
      supplierName: supplierName(data, draft.supplierId),
      status: draft.status,
      issued: false,
      date: draft.createdAtUtc ?? draft.createdOn,
      note: draft.warehouse + ' · Saved draft',
      keywords: [draft.notes],
    }))
  return [...issuedRows, ...draftRows].sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
}

export function filterDashboardRows(
  rows: DashboardRow[],
  { month, search, supplierId, status }: OrderFilters,
  supplierNames: Map<string, string>,
): DashboardRow[] {
  return rows.filter(
    (row) =>
      (!status || row.status === status) &&
      (!supplierId || row.supplierId === supplierId) &&
      (!month || row.date.startsWith(month)) &&
      match(
        search,
        row.reference,
        supplierNames.get(row.supplierId),
        row.status,
        row.note,
        ...row.keywords,
      ),
  )
}

function supplierName(data: PurchasingData, id: string): string {
  return data.suppliers.find((supplier) => supplier.id === id)?.name ?? ''
}
