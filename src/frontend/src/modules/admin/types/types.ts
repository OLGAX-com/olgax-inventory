export type AdminDashboardMetric = {
  available: boolean
  value: number | null
  note: string
}

export type AdminDashboardListMetric<T> = {
  available: boolean
  value: T[] | null
  note: string
  scale?: number | null
}

export type AdminDashboardActivity = {
  id: string
  title: string
  category: string
  outcome: string
  occurredAtUtc: string
  description?: string
  displayWhen?: string
  kind?: 'inventory' | 'order' | 'permissions'
}

export type AdminDashboardData = {
  totalProducts: AdminDashboardMetric
  activeUsers: AdminDashboardMetric
  activeBranches: AdminDashboardMetric
  activeWarehouses: AdminDashboardMetric
  pendingOrders: AdminDashboardMetric
  lowStockItems: AdminDashboardMetric
  lowStock: AdminDashboardListMetric<{ id: string; location: string; items: number }>
  todayMovements: AdminDashboardMetric
  stockFlowChangePercent: AdminDashboardMetric
  movementSamples: AdminDashboardListMetric<number>
  topSellers: AdminDashboardListMetric<{
    id: string
    name: string
    sku: string
    percentage: number
  }>
  activity: AdminDashboardActivity[]
  activityCoverage: 'complete' | 'partial'
  activityNote: string
}

export interface AdminDashboardService {
  getDashboard(signal?: AbortSignal): Promise<AdminDashboardData>
}

export type AdminDashboardApiMetric = {
  available: boolean
  value: number | null
  note: string | null
}
export type AdminDashboardApiListMetric<T> = {
  available: boolean
  value: T[] | null
  note: string | null
  scale?: number | null
}
export type AdminDashboardApiResponse = {
  generatedAtUtc: string
  totalProducts: AdminDashboardApiMetric
  activeUsers: AdminDashboardApiMetric
  activeBranches: AdminDashboardApiMetric
  activeWarehouses: AdminDashboardApiMetric
  pendingPurchaseOrders: AdminDashboardApiMetric
  lowStockItems: AdminDashboardApiMetric
  lowStockByLocation: AdminDashboardApiListMetric<{ location: string; items: number }>
  todayMovements: AdminDashboardApiMetric
  stockFlowChangePercent: AdminDashboardApiMetric
  movementSamples: AdminDashboardApiListMetric<number>
  topSellers: AdminDashboardApiListMetric<{ name: string; sku: string; percentage: number }>
  recentActivity: {
    id: string
    title: string
    category: string
    outcome: string
    occurredAtUtc: string
  }[]
  recentActivityCoverage: 'complete' | 'partial'
  recentActivityNote: string
}
