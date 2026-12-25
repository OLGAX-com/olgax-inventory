import type { PurchaseOrder, PurchasingData } from '../types/domain'

export type DraftReportFilters = { month: string; supplierId: string; search: string }

export function filterDraftsByDatePeriod(
  data: PurchasingData,
  periodDays: number | null,
  now = new Date(),
): PurchasingData {
  if (periodDays === null) return data
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  start.setUTCDate(start.getUTCDate() - periodDays)
  const startDate = start.toISOString().slice(0, 10)
  return { ...data, orders: data.orders.filter((order) => order.createdOn >= startDate) }
}

export function getDraftActivityReport(data: PurchasingData, filters: DraftReportFilters) {
  const search = filters.search.trim().toLocaleLowerCase()
  const orders = data.orders.filter(
    (order) =>
      order.status === 'Draft' &&
      (!filters.month || order.createdOn.startsWith(filters.month)) &&
      (!filters.supplierId || order.supplierId === filters.supplierId) &&
      (!search ||
        [order.reference, supplierName(data, order.supplierId), order.warehouse, order.notes].some(
          (value) => value.toLocaleLowerCase().includes(search),
        )),
  )
  const suppliers = new Map<
    string,
    { id: string; name: string; draftCount: number; lineCount: number; quantity: number }
  >()
  for (const order of orders) {
    const supplier = suppliers.get(order.supplierId) ?? {
      id: order.supplierId,
      name: supplierName(data, order.supplierId) || 'Saved supplier snapshot',
      draftCount: 0,
      lineCount: 0,
      quantity: 0,
    }
    supplier.draftCount++
    supplier.lineCount += order.lines.length
    supplier.quantity += order.lines.reduce((sum, line) => sum + line.quantity, 0)
    suppliers.set(order.supplierId, supplier)
  }

  return {
    orders,
    suppliers: [...suppliers.values()].sort((left, right) => left.name.localeCompare(right.name)),
    draftCount: orders.length,
    lineCount: orders.reduce((sum, order) => sum + order.lines.length, 0),
    quantity: orders.reduce(
      (sum, order) => sum + order.lines.reduce((lineSum, line) => lineSum + line.quantity, 0),
      0,
    ),
  }
}

export function draftReportCsvRows(
  orders: PurchaseOrder[],
  data: PurchasingData,
): (string | number | null)[][] {
  return [
    ['AUREVIX REAL - authenticated user Draft activity; quantities only, not spend'],
    ['PO reference', 'Supplier', 'Warehouse', 'Created', 'Lines', 'Quantity', 'Status'],
    ...orders.map((order) => [
      order.reference,
      supplierName(data, order.supplierId) || 'Saved supplier snapshot',
      order.warehouse,
      order.createdOn,
      order.lines.length,
      order.lines.reduce((sum, line) => sum + line.quantity, 0),
      order.status,
    ]),
  ]
}

function supplierName(data: PurchasingData, id: string): string {
  return data.suppliers.find((supplier) => supplier.id === id)?.name ?? ''
}
