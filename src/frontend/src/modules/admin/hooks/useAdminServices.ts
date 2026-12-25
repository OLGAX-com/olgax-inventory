import { useMemo, useState } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import type { Session } from '../../../services/auth'
import { createAdminPrivateChatService } from '../chat/service'
import { createAdminAccessService } from '../services/adminAccessService'
import { createAdminAuditService } from '../services/adminAuditService'
import { createAdminLocationService } from '../services/adminLocationService'
import { createAdminProductService } from '../services/adminProductService'
import { createAdminReportService } from '../services/adminReportService'
import { createAdminSettingsService } from '../services/adminSettingsService'

/**
 * Creates the services once for each session. In Demo mode the services hold the sample changes,
 * so they must stay the same while the user moves between the Admin pages.
 */
export function useAdminServices(
  session: Session,
  theme: DashboardTheme,
  onSessionRejected: () => void,
) {
  const [initialTheme] = useState(theme)
  return useMemo(() => {
    const locations = createAdminLocationService(session, onSessionRejected)
    return {
      access: createAdminAccessService(session, onSessionRejected),
      audit: createAdminAuditService(session, onSessionRejected),
      chat: createAdminPrivateChatService(session),
      locations,
      products: createAdminProductService(session, onSessionRejected),
      reports: createAdminReportService(session, locations),
      settings: createAdminSettingsService(session, initialTheme),
    }
  }, [session, onSessionRejected, initialTheme])
}
