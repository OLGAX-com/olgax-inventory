import type { Dispatch, SetStateAction } from 'react'
import type { ManagerSopDeduction } from '../../types/warehouseTypes'

export function SopImprovements({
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
      <h3 style={{ fontSize: '16px', fontWeight: 700 }}>
        Verified Improvements (+{summary.restoredMarks} pts)
      </h3>
      <p>Improvements verified by Operations Admin after containment evidence was reviewed.</p>
      <div className="wm-callout-box">
        {summary.restoredFindings.length === 0 && (
          <p className="wm-td-muted" style={{ margin: 0 }}>
            No verified improvements recorded yet.
          </p>
        )}
        {summary.restoredFindings.map((item) => (
          <div className="wm-callout-row" key={item.id}>
            <span>
              {item.zone} · {item.criterion}
            </span>
            <button
              type="button"
              className="wm-link-btn"
              onClick={() => setSelectedDeduction(item)}
            >
              <strong className="wm-text-green">
                {item.evidenceNote?.match(/\+\d+\s*pts?/)?.[0] ||
                  `+${Math.abs(item.marksDeducted)} pts`}{' '}
                restored
              </strong>
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}
