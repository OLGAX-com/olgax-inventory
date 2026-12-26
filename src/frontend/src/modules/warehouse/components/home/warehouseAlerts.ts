import type {
  BranchRequest,
  StockAdjustment,
  WarehouseException,
  WarehousePage,
  WarehouseStore,
} from '../../types/warehouseTypes'

export type WarehouseAlert = {
  key: string
  icon: string
  title: string
  meta: string
  page: WarehousePage
}

/** The work that waits for the manager. Each alert opens the page where it can be done. */
export function buildWarehouseAlerts({
  requests,
  adjustments,
  exceptions,
  replenishments,
  openOrderCount,
}: {
  requests: BranchRequest[]
  adjustments: StockAdjustment[]
  exceptions: WarehouseException[]
  replenishments: WarehouseStore['replenishments']
  openOrderCount: number
}): WarehouseAlert[] {
  const openExceptions = exceptions.filter((item) => item.status !== 'Resolved')
  const pendingCounts = adjustments.filter((item) => item.status === 'Pending Review')
  const pendingRequests = requests.filter((item) => item.status === 'Pending')
  const alerts: WarehouseAlert[] = []

  if (openOrderCount > 0 || replenishments.length > 0) {
    alerts.push({
      key: 'inbound',
      icon: '/figma-assets/warehouse/alert-po.svg',
      title:
        openOrderCount > 0
          ? `Inbound POs Tracked (${openOrderCount})`
          : `Replenishments Queued (${replenishments.length})`,
      meta: replenishments[0]?.date || 'Accepted purchase orders',
      page: 'requests',
    })
  }
  alerts.push(
    {
      key: 'exceptions',
      icon: '/figma-assets/warehouse/alert-fragile.svg',
      title:
        openExceptions.length > 0
          ? `${openExceptions.length} Open Exceptions`
          : 'No Open Exceptions',
      meta: openExceptions[0]?.reportedDate || 'All resolved',
      page: 'exceptions',
    },
    {
      key: 'adjustments',
      icon: '/figma-assets/warehouse/alert-adj.svg',
      title:
        pendingCounts.length > 0
          ? `${pendingCounts.length} Stock Adjustments Pending`
          : 'No pending counts',
      meta: pendingCounts[0]?.date || 'No pending adjustments',
      page: 'adjustments',
    },
    {
      key: 'requests',
      icon: '/figma-assets/warehouse/alert-variance.svg',
      title:
        pendingRequests.length > 0
          ? `${pendingRequests.length} Branch Requests Awaiting Review`
          : 'All Branch Requests Reviewed',
      meta: requests[0]?.requestedDate || 'Up to date',
      page: 'requests',
    },
  )
  return alerts
}

export type WarehousePriorityItem = {
  key: 'low-stock' | 'branch-requests' | 'inbound-orders' | 'exceptions'
  icon: string
  title: string
  subtitle: string
  count: number
  page: WarehousePage
  section: string
  statusFilter?: string
  actionLabel: string
}

/**
 * Builds the four Warehouse Priorities entries for HomePage linking directly to:
 * 1) Low Stock Items -> Central Warehouse Inventory filtered to Low Stock
 * 2) Branch Requests -> Requests -> Branch Incoming Requests
 * 3) Inbound Purchase Orders -> Requests -> Received Inventory & Inbound Purchase Orders
 * 4) Exception Register -> Exceptions -> Exception Register
 */
export function buildWarehousePriorities({
  lowStockCount,
  pendingBranchRequestsCount,
  inboundPoCount,
  pendingInboundPoCount,
  goodsReceiptsCount,
  exceptionRegisterCount,
}: {
  lowStockCount: number
  pendingBranchRequestsCount: number
  inboundPoCount: number
  pendingInboundPoCount: number
  goodsReceiptsCount: number
  exceptionRegisterCount: number
}): WarehousePriorityItem[] {
  const inboundTotal = inboundPoCount > 0 ? inboundPoCount : goodsReceiptsCount
  return [
    {
      key: 'low-stock',
      icon: '/figma-assets/warehouse/alert-variance.svg',
      title: `Low Stock Items (${lowStockCount})`,
      subtitle:
        lowStockCount > 0
          ? `${lowStockCount} SKU${lowStockCount === 1 ? '' : 's'} below reorder level`
          : 'All stock levels above reorder threshold',
      count: lowStockCount,
      page: 'inventory',
      section: 'inventory-table',
      statusFilter: 'Low Stock',
      actionLabel: 'View',
    },
    {
      key: 'branch-requests',
      icon: '/figma-assets/warehouse/alert-adj.svg',
      title: `Branch Requests (${pendingBranchRequestsCount})`,
      subtitle:
        pendingBranchRequestsCount > 0
          ? `${pendingBranchRequestsCount} awaiting review in incoming queue`
          : 'No pending branch requests',
      count: pendingBranchRequestsCount,
      page: 'requests',
      section: 'requests-incoming',
      actionLabel: 'Review',
    },
    {
      key: 'inbound-orders',
      icon: '/figma-assets/warehouse/alert-po.svg',
      title: `Inbound Purchase Orders (${inboundTotal})`,
      subtitle:
        inboundPoCount > 0
          ? `${pendingInboundPoCount} pending arrival · ${goodsReceiptsCount} receipts logged`
          : `${goodsReceiptsCount} receipts from Purchasing`,
      count: inboundTotal,
      page: 'requests',
      section: 'requests-inbound',
      actionLabel: 'View',
    },
    {
      key: 'exceptions',
      icon: '/figma-assets/warehouse/alert-fragile.svg',
      title: `Exception Register (${exceptionRegisterCount})`,
      subtitle:
        exceptionRegisterCount > 0
          ? `${exceptionRegisterCount} near-expiry / expired items`
          : 'No active expiry exceptions',
      count: exceptionRegisterCount,
      page: 'exceptions',
      section: 'exceptions-register',
      actionLabel: 'View',
    },
  ]
}

/** Formats a Date or ISO instant into YYYY-MM-DD in Sri Lanka Standard Time (UTC+05:30). */
export function toSriLankaDateKey(value: Date | string): string | null {
  const dt = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(dt.getTime())) return null
  const sl = new Date(dt.getTime() + 330 * 60_000)
  const y = sl.getUTCFullYear()
  const m = String(sl.getUTCMonth() + 1).padStart(2, '0')
  const d = String(sl.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * Counts today's rows matching the HistoryPage Stock Movement History / Recent warehouse activity table
 * using Sri Lanka local calendar date (UTC+05:30).
 */
export function countTodayMovementLogRows(
  logs: Array<{ type?: string; createdAt?: string; timestamp?: string }>,
  isRealMode: boolean,
  referenceDate: Date = new Date()
): number {
  const todayKey = toSriLankaDateKey(referenceDate)
  if (!todayKey) return 0
  return logs.filter((log) => {
    if (!isRealMode && log.type !== 'Receipt' && log.type !== 'Dispatch') return false
    const rawDate = log.createdAt || log.timestamp
    if (!rawDate) return false
    if (!isRealMode && rawDate.startsWith('Today')) return true
    return toSriLankaDateKey(rawDate) === todayKey
  }).length
}
