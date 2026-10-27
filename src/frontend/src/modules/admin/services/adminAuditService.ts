import type { Session } from '../../../services/auth.ts'
import type { AdminAuditService } from '../auditTypes.ts'
import { auditData } from '../mocks/auditData.ts'

// Deliberately read-only: no mutations, browser storage, event capture or network calls.
export function createAdminAuditService(session: Session): AdminAuditService {
  return {
    mode: session.mode,
    async getEvents() {
      if (!session.user.roles.includes('Admin')) throw new Error('Admin access is required for Audit & Activity Logs.')
      if (session.mode !== 'demo') throw new Error('Audit backend integration is unavailable in REAL mode. No sample records or demo fallback are provided.')
      return structuredClone(auditData)
    },
  }
}
