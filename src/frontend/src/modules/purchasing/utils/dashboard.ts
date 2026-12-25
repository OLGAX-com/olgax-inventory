import type { DashboardData, OrderFilters, PurchaseOrderSummary } from '../types/types.ts'

export const emptyFilters: OrderFilters = { search: '', status: '', supplierId: '', month: '' }
export const formatLkr = (amount: number) =>
  new Intl.NumberFormat('en-LK', {
    style: 'currency',
    currency: 'LKR',
    minimumFractionDigits: 2,
  }).format(amount)
export function filterOrders(data: DashboardData, filters: OrderFilters): PurchaseOrderSummary[] {
  const query = filters.search.trim().toLocaleLowerCase()
  return data.orders.filter((order) => {
    const supplier = data.suppliers.find((item) => item.id === order.supplierId)?.name ?? ''
    return (
      (!query ||
        `${order.reference} ${supplier} ${order.warehouse}`.toLocaleLowerCase().includes(query)) &&
      (!filters.status || order.status === filters.status) &&
      (!filters.supplierId || order.supplierId === filters.supplierId) &&
      (!filters.month || order.createdOn.startsWith(filters.month))
    )
  })
}
export function getDashboardCounts(data: DashboardData) {
  return {
    outstanding: data.orders.filter((order) => order.outstanding).length,
    awaitingReview: data.orders.filter((order) => order.awaitingReview).length,
    partial: data.orders.filter((order) => order.status === 'Partially Received').length,
    supplierReplies: data.orders.filter((order) => order.supplierReplyToReview).length,
    lowStock: data.lowStockCandidates.length,
    receipts: data.orders.filter((order) => order.receiptToReview).length,
  }
}
// Eight recent weeks aligned with the fixtures, plus an earlier-records bucket when needed.
export function getWeeklyOrderCounts(data: DashboardData) {
  const anchor = Date.UTC(2026, 8, 1)
  const weekMs = 7 * 86400000
  const dates = data.orders.map((order) => Date.parse(`${order.createdOn}T00:00:00Z`))
  const latest = dates.reduce((max, date) => Math.max(max, date), anchor)
  const start = anchor + Math.max(0, Math.floor((latest - anchor) / weekMs) - 7) * weekMs
  const earlier = dates.filter((date) => date < start).length
  const weeks = Array.from({ length: 8 }, (_, index) => {
    const from = start + index * 7 * 86400000
    const to = from + 7 * 86400000
    return {
      label: new Date(from).toISOString().slice(5, 10),
      count: data.orders.filter((order) => {
        const date = Date.parse(`${order.createdOn}T00:00:00Z`)
        return date >= from && date < to
      }).length,
    }
  })
  return earlier ? [{ label: 'Earlier', count: earlier }, ...weeks] : weeks
}
