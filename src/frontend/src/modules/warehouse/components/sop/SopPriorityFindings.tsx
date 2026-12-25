import type { Dispatch, SetStateAction } from 'react'
import { FindingPill } from './FindingPill'
import type { ManagerSopDeduction } from '../../types/warehouseTypes'

export function SopPriorityFindings({
  summary,
  setSelectedDeduction,
}: {
  summary: {
    score: number
    maxScore: number
    deducted: number
    restoredMarks: number
    restoredFindings: ManagerSopDeduction[]
    openFindings: ManagerSopDeduction[]
    criticalCount: number
    warningCount: number
    priorityFindings: ManagerSopDeduction[]
  }
  setSelectedDeduction: Dispatch<SetStateAction<ManagerSopDeduction | null>>
}) {
  return (
    <section className="wm-card">
      <div>
        <h3 style={{ fontSize: '16px', fontWeight: 700 }}>
          Priority audit findings ({summary.priorityFindings.length})
        </h3>
        <p>
          Critical findings need containment now. Warnings are linked to existing deductions, not
          extra penalties.
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {summary.priorityFindings.length === 0 && (
          <p className="wm-td-muted" style={{ margin: 0 }}>
            No open priority findings.
          </p>
        )}
        {summary.priorityFindings.map((ded) => (
          <div key={ded.id} className="wm-sop-finding-row">
            <div>
              <strong>{ded.criterion}</strong>
              <small className="wm-d-block wm-td-muted">
                {ded.id} · {ded.assignedStaff}
              </small>
            </div>
            <div>
              <strong>{ded.department}</strong>
              <small className="wm-d-block wm-td-muted">{ded.zone}</small>
            </div>
            <strong className="wm-text-red">{ded.marksDeducted}</strong>
            <FindingPill status={ded.status} />
            <button
              type="button"
              className="wm-link-btn"
              style={{ textAlign: 'right' }}
              onClick={() => setSelectedDeduction(ded)}
            >
              Review finding →
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}
