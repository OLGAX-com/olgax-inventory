import type { PurchasingData } from '../types/domain'
import { reportPeriodStart } from './reportPeriods.ts'

const maxChartMonths = 12

export type DraftReportFilters = { month: string; supplierId: string; search: string }

export function filterDraftsByDatePeriod(
  data: PurchasingData,
  periodDays: number | null,
  now = new Date(),
): PurchasingData {
  const startDate = reportPeriodStart(periodDays, now.toISOString().slice(0, 10))
  if (!startDate) return data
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

/** Counts records per month for the chart. Only the latest active months are kept, oldest first. */
export function activityByMonth(dates: string[]): [month: string, count: number][] {
  const counts = new Map<string, number>()
  for (const date of dates) {
    const month = date.slice(0, 7)
    counts.set(month, (counts.get(month) ?? 0) + 1)
  }
  return [...counts].sort(([a], [b]) => a.localeCompare(b)).slice(-maxChartMonths)
}

function supplierName(data: PurchasingData, id: string): string {
  return data.suppliers.find((supplier) => supplier.id === id)?.name ?? ''
}
