import type {
  PurchaseOrder,
  PurchaseOrderRevision,
  PurchasingData,
  PurchasingQuotationHistory,
} from '../types/domain'

export type DraftHistoryFilters = { month: string; supplierId: string; search: string }

export function getDraftHistory(
  data: PurchasingData,
  filters: DraftHistoryFilters,
): PurchaseOrder[] {
  const search = filters.search.trim().toLocaleLowerCase()
  return data.orders
    .filter(
      (order) =>
        order.status === 'Draft' &&
        (!filters.month || order.createdOn.startsWith(filters.month)) &&
        (!filters.supplierId || order.supplierId === filters.supplierId) &&
        (!search ||
          [
            order.reference,
            supplierName(data, order.supplierId),
            order.warehouse,
            order.notes,
          ].some((value) => value.toLocaleLowerCase().includes(search))),
    )
    .sort((left, right) => timestamp(right) - timestamp(left))
}

export function draftHistoryCsvRows(
  orders: PurchaseOrder[],
  data: PurchasingData,
  revisions: PurchaseOrderRevision[] = [],
): (string | number | null)[][] {
  const orderIds = new Set(orders.map((order) => order.id))
  const snapshots = revisions.filter((revision) => orderIds.has(revision.purchaseOrderId))
  return [
    ['AUREVIX REAL - authenticated account Draft history; no unrecorded or inferred data'],
    ['Current Drafts'],
    [
      'PO reference',
      'Supplier',
      'Warehouse',
      'Created UTC',
      'Last saved UTC',
      'Current revision',
      'Lines',
      'Quantity',
      'Status',
    ],
    ...orders.map((order) => [
      order.reference,
      supplierName(data, order.supplierId),
      order.warehouse,
      order.createdOn,
      dateOnly(order.updatedAtUtc) ?? order.createdOn,
      order.revision ?? 1,
      order.lines.length,
      order.lines.reduce((sum, line) => sum + line.quantity, 0),
      order.status,
    ]),
    ['Revision snapshots'],
    [
      'PO reference',
      'Revision',
      'Saved by',
      'Changed at UTC',
      'Changes',
      'Supplier',
      'Warehouse',
      'Expected delivery',
      'Notes',
      'Line number',
      'Product',
      'Product code',
      'Quantity',
      'Unit',
    ],
    ...snapshots.flatMap((revision) =>
      revision.lines.map((line) => [
        revision.reference,
        revision.revision,
        revision.changedByUsername,
        revision.changedAtUtc,
        revision.changes.join('; '),
        revision.supplierName,
        revision.warehouseName,
        revision.expectedDeliveryDate,
        revision.notes,
        line.lineNumber,
        line.productName,
        line.productCode,
        line.quantity,
        line.unit,
      ]),
    ),
  ]
}

/** One row for each line of each saved quotation revision. */
export function quotationHistoryCsvRows(
  quotationReference: string,
  revisions: PurchasingQuotationHistory[],
): (string | number | null)[][] {
  return [
    ['Quotation history snapshots'],
    [
      'Quotation reference',
      'Revision',
      'Supplier snapshot',
      'External reference',
      'Actor',
      'Changed at UTC',
      'Date',
      'Valid from',
      'Valid until',
      'Currency',
      'Notes',
      'Line number',
      'Product',
      'Product code',
      'Unit',
      'Quoted quantity',
      'Quoted unit price',
      'Available quantity',
    ],
    ...revisions.flatMap((snapshot) =>
      snapshot.lines.map((line, index) => [
        quotationReference,
        snapshot.revision,
        snapshot.supplierNameSnapshot,
        snapshot.externalQuotationReference,
        snapshot.changedByUsername,
        snapshot.changedAtUtc,
        snapshot.quotationDate,
        snapshot.validFrom,
        snapshot.validUntil,
        snapshot.currencyCode,
        snapshot.notes,
        index + 1,
        line.productNameSnapshot,
        line.productCodeSnapshot,
        line.unitSnapshot,
        line.quotedQuantity,
        line.unitPrice,
        line.availableQuantity,
      ]),
    ),
  ]
}

function timestamp(order: PurchaseOrder): number {
  const value = Date.parse(order.updatedAtUtc ?? order.createdAtUtc ?? order.createdOn)
  return Number.isNaN(value) ? 0 : value
}

function dateOnly(value?: string): string | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.valueOf()) ? null : date.toISOString().slice(0, 10)
}

function supplierName(data: PurchasingData, id: string): string {
  return data.suppliers.find((supplier) => supplier.id === id)?.name ?? 'Saved supplier snapshot'
}
