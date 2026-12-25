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
