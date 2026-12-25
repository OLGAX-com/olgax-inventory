import type { PurchaseOrderSummary } from '../types/types.ts'
import type {
  PurchasingData,
  PurchasingRoute,
  ScreenId,
  StockAlert,
  QueueFilter,
} from '../types/domain.ts'

export const screenNames: Record<ScreenId, string> = {
  P01: 'Purchase Order Dashboard',
  P02: 'Low-Stock Notification Center',
  P03: 'Purchasing Reports',
  P04: 'Create/Edit Purchase Order',
  P05: 'PO Details & Approval',
  P06: 'Supplier Catalog & Price Comparison',
  P07: 'Purchase Suggestions & Supplier Proposals',
  P08: 'Purchase History & Supplier Performance',
  P09: 'Private Chat',
  P10Settings: 'Settings',
  P11: 'Order Delivery Tracking',
}
/** The server checks the same length in PurchasingPreferenceOptions.cs. */
export const MAX_SEARCH_TEXT_LENGTH = 128
/** Waits until the user stops typing, so one search does not send a request for every letter. */
export const SEARCH_DELAY_MS = 250
const routeKeys = [
  'orderId',
  'quotationId',
  'deliveryId',
  'productId',
  'warehouseId',
  'supplierId',
  'offerId',
  'proposalId',
  'alertId',
] as const
export function parsePurchasingRoute(hash: string): PurchasingRoute {
  const [path, search = ''] = hash.replace(/^#/, '').split('?')
  const requestedScreen = path?.replace('/purchasing/', '')
  const screen = (requestedScreen === 'P10' ? 'P10Settings' : requestedScreen) as ScreenId
  const route: PurchasingRoute = { screen: Object.hasOwn(screenNames, screen) ? screen : 'P01' }
  const query = new URLSearchParams(search)
  for (const key of routeKeys) {
    const value = query.get(key)
    if (value && value.length <= 120) route[key] = value
  }
  const section = query.get('section')
  if (route.screen === 'P10Settings' && (section === 'profile' || section === 'security'))
    route.section = section
  const queue = query.get('queue')
  if (queue === 'review' || queue === 'replies' || queue === 'receipts') route.queue = queue
  return route
}
export function routeHash(route: PurchasingRoute) {
  const query = new URLSearchParams()
  for (const key of routeKeys) if (route[key]) query.set(key, route[key])
  if (route.screen === 'P10Settings' && route.section) query.set('section', route.section)
  if (route.queue) query.set('queue', route.queue)
  return `#/purchasing/${route.screen}${query.size ? `?${query}` : ''}`
}
export function pendingOrders(data: PurchasingData, alert: StockAlert) {
  return data.orders
    .filter((order) => order.outstanding && order.warehouseId === alert.warehouseId)
    .flatMap((order) =>
      order.lines
        .filter((line) => line.productId === alert.productId)
        .map((line) => ({ order, line })),
    )
}
export const findProduct = (data: PurchasingData, id: string) =>
  data.products.find((product) => product.id === id)
export const supplierName = (data: PurchasingData, id: string) =>
  data.suppliers.find((supplier) => supplier.id === id)?.name ?? 'Unknown supplier'
export const warehouseName = (data: PurchasingData, id: string) =>
  data.warehouses.find((warehouse) => warehouse.id === id)?.name ?? 'Unknown warehouse'
export const dateLabel = (date: string) =>
  date
    ? new Intl.DateTimeFormat('en-LK', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(date))
    : 'Not confirmed'

/** Shows a saved time in UTC, because every user must see the same history. */
export function utcLabel(value: string): string {
  const timestamp = new Date(value)
  return Number.isNaN(timestamp.valueOf())
    ? 'Invalid timestamp'
    : `${new Intl.DateTimeFormat('en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'UTC',
      }).format(timestamp)} UTC`
}

// Each dashboard queue shows the orders that have this flag.
const queueFlags = {
  review: 'awaitingReview',
  replies: 'supplierReplyToReview',
  receipts: 'receiptToReview',
} as const satisfies Record<QueueFilter, keyof PurchaseOrderSummary>
export function ordersForQueue<T extends PurchaseOrderSummary>(
  orders: T[],
  queue?: QueueFilter,
): T[] {
  if (!queue) return orders
  return orders.filter((order) => order[queueFlags[queue]])
}
