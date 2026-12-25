import type { AppMode } from '../../../app/config.ts'
import type { Session } from '../../../services/auth.ts'
import { adminDashboardData } from '../data/mocks/dashboardData.ts'
import type { AdminDashboardService } from '../types/types.ts'
import { createAdminApi } from './adminApi.ts'
import { isDashboardResponse, toDashboardData } from './dashboardResponse.ts'

export function createAdminDashboardService(
  sessionOrMode: AppMode | Session,
  onSessionRejected?: (session: Session) => void,
): AdminDashboardService {
  const session = typeof sessionOrMode === 'string' ? null : sessionOrMode
  if ((session?.mode ?? sessionOrMode) === 'demo')
    return {
      async getDashboard() {
        return structuredClone(adminDashboardData)
      },
    }

  const api = createAdminApi(session, {
    name: 'Admin Dashboard',
    failure: 'The live Admin Dashboard could not be loaded. Retry. No demo data is shown.',
    onSessionRejected,
  })
  return {
    async getDashboard(signal) {
      const reply = await api<unknown>('/api/admin/dashboard', { signal })
      if (!isDashboardResponse(reply))
        throw new Error('The live Admin Dashboard response was invalid. No demo data is shown.')
      return toDashboardData(reply)
    },
  }
}
