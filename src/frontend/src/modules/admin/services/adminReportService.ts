import type { Session } from '../../../services/auth.ts'
import type { AdminLocationService } from '../types/locationTypes.ts'
import type { AdminReportService } from '../types/reportTypes.ts'
import { reportData, reportDemoDate } from '../data/mocks/reportData.ts'
import { buildAdminReport, eligibleReportLocations } from '../utils/reports.ts'

export function createAdminReportService(
  session: Session,
  locations: AdminLocationService,
): AdminReportService {
  const guard = () => {
    if (!session.user.roles.includes('Admin'))
      throw new Error('Admin access is required for Reports & Analytics.')
    if (session.mode !== 'demo' || locations.mode !== 'demo')
      throw new Error(
        'Reports backend integration is unavailable in REAL mode. No demo fallback or export generation is provided.',
      )
  }
  const getLocations = async () => {
    guard()
    return eligibleReportLocations(await locations.getLocations())
  }
  const getReport: AdminReportService['getReport'] = async (filters) => {
    guard()
    const requested = { ...filters }
    return buildAdminReport(reportData, requested, await getLocations(), reportDemoDate)
  }
  return {
    mode: session.mode,
    getLocations,
    getReport,
    async previewReport(filters, format) {
      guard()
      if (format !== 'PDF' && format !== 'CSV') throw new Error('Choose PDF or CSV preview.')
      return {
        format,
        report: await getReport(filters),
        generated: false,
        message:
          'Export preview only. PDF/CSV generation requires backend integration. No file was generated or queued.',
      }
    },
  }
}
