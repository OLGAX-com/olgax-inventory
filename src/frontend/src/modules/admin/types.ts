export type AdminDashboardData = {
  totalProducts: number
  pendingOrders: number
  todayMovements: number
  activeBranches: number
  stockFlowChangePercent: number
  // Illustrative chart heights from Figma, not measured quantities or business rules.
  movementSamples: number[]
  lowStockScale: number
  lowStock: { id: string; location: string; items: number }[]
  topSellers: { id: string; name: string; sku: string; percentage: number }[]
  activity: { id: string; title: string; description: string; when: string; kind: 'inventory' | 'order' | 'permissions' }[]
}

export interface AdminDashboardService {
  getDashboard(): Promise<AdminDashboardData>
}
