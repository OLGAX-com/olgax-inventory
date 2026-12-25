import { dashboardData } from '../data/mocks/dashboardData.ts'
import type { PurchasingMode, PurchasingService } from '../types/types.ts'

export const mockPurchasingService: PurchasingService = {
  async getDashboard() {
    return structuredClone(dashboardData)
  },
}
const unavailableRealService: PurchasingService = {
  async getDashboard() {
    throw new Error('Purchasing API is not connected. No demo data is used in REAL mode.')
  },
}
export function createPurchasingService(mode: PurchasingMode): PurchasingService {
  return mode === 'demo' ? mockPurchasingService : unavailableRealService
}
