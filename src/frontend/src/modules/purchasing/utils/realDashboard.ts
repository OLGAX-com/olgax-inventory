import type { PurchasingData, PurchaseOrder } from '../types/domain'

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

function supplierName(data: PurchasingData, id: string): string {
  return data.suppliers.find((supplier) => supplier.id === id)?.name ?? ''
}
