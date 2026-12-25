import { matchesSearch } from '../../../../utils/search.ts'
import type { WarehouseSopFinding } from '../../types/warehouseStaffTypes'

type FindingStatus = WarehouseSopFinding['status']

export type FindingFilter = { search: string; department: string; status: FindingStatus | 'All' }

/** A warning is open until staff acknowledge it or submit evidence. */
export const isOpenWarning = ({ status }: WarehouseSopFinding) =>
  status === 'Warning' || status === 'Critical'

/** Staff can still send evidence for these findings. */
export const needsEvidence = (finding: WarehouseSopFinding) =>
  finding.status === 'Assigned' || isOpenWarning(finding)

export function summariseFindings(findings: WarehouseSopFinding[]) {
  return {
    openActions: findings.filter(({ status }) => status === 'Assigned' || status === 'Critical'),
    warnings: findings.filter(isOpenWarning),
    awaitingReview: findings.filter(({ status }) => status === 'Awaiting admin review'),
    verified: findings.filter(({ status }) => status === 'Verified correction'),
  }
}

export function filterFindings(
  findings: WarehouseSopFinding[],
  { search, department, status }: FindingFilter,
) {
  return findings.filter(
    (finding) =>
      matchesSearch(search, [finding.title, finding.reference, finding.zone]) &&
      (department === 'All' || finding.department === department) &&
      (status === 'All' || finding.status === status),
  )
}
