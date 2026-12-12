import type { AppMode } from '../../../app/config.ts'
import { adminDashboardData } from '../data/mocks/dashboardData.ts'
import type { AdminDashboardService } from '../types/types.ts'

export function createAdminDashboardService(mode: AppMode): AdminDashboardService {
  return {
    async getDashboard() {
      if (mode !== 'demo') throw new Error('Admin Dashboard API is not connected. No demo data is used in REAL mode.')
      return structuredClone(adminDashboardData)
    },
  }
}
