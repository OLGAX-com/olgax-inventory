import type { ManagerSopDeduction, WarehouseStore } from '../../types/warehouseTypes'

/** Totals of the SOP audit: marks from the scorecards and counts from the findings. */
export function summarizeSopAudit(
  scorecards: WarehouseStore['sopScorecards'],
  findings: ManagerSopDeduction[],
) {
  const withStatus = (status: ManagerSopDeduction['status']) =>
    findings.filter((finding) => finding.status === status)
  const openFindings = findings.filter(
    (finding) => finding.status === 'Pending Action' || finding.status === 'Warning',
  )
  const unresolved = findings.filter((finding) => finding.status !== 'Verified & Restored')

  return {
    // The API can send decimal marks as text, so they are converted before adding.
    score: scorecards.reduce((sum, card) => sum + Number(card.score || 0), 0),
    maxScore: scorecards.reduce((sum, card) => sum + Number(card.maxScore), 0),
    deducted: scorecards.reduce((sum, card) => sum + card.deductions, 0),
    restoredMarks: scorecards.reduce((sum, card) => sum + card.restored, 0),
    restoredFindings: withStatus('Verified & Restored'),
    openFindings,
    criticalCount: withStatus('Pending Action').length,
    warningCount: withStatus('Warning').length,
    priorityFindings: openFindings.length > 0 ? openFindings : unresolved,
  }
}

/** Zones are stored as one text, separated by new lines or " / ". */
export function splitZones(zones: string): string[] {
  return zones
    .split(/\n|\s\/\s/)
    .map((zone) => zone.trim())
    .filter(Boolean)
}
