import { demoSopImprovements } from '../../data/demo/sop'
import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'
import type { FindingActions } from './findingActions'
import { summariseFindings } from './findingRules'

export function SopImprovements({ onViewRecord }: Pick<FindingActions, 'onViewRecord'>) {
  const { sopFindings, isRealMode } = useWarehouseStaff()
  const { verified } = summariseFindings(sopFindings)
  return (
    <div className="ws-sop-improvements-content ws-fade-in">
      <WarehouseStaffPanel
        title={
          isRealMode ? 'Verified corrections' : 'Verified restorations & recovered marks (+5 pts)'
        }
        description="Marks restored after corrective evidence was audited and verified by central operations."
      >
        <div className="ws-sop-improvements-list">
          {isRealMode ? (
            verified.length ? (
              verified.map((finding) => (
                <div key={finding.id} className="ws-sop-improvement-card">
                  <h4>{finding.title}</h4>
                  <p>
                    {finding.department} · {finding.zone}
                  </p>
                  <p>{finding.evidenceNote}</p>
                  <button
                    type="button"
                    className="ws-btn ws-btn--outline"
                    onClick={() => onViewRecord(finding)}
                  >
                    View verification
                  </button>
                </div>
              ))
            ) : (
              <p>No verified corrections.</p>
            )
          ) : (
            demoSopImprovements.map((item) => (
              <div key={item.title} className="ws-sop-improvement-card">
                <div className="ws-sop-improvement-top">
                  <div>
                    <span className="ws-sop-points ws-sop-points--plus">{item.marks}</span>
                    <h4>{item.title}</h4>
                    <p>{item.place}</p>
                  </div>
                  <span className="ws-sop-status-pill ws-sop-status-pill--verified">
                    Verified by Admin
                  </span>
                </div>
                <div className="ws-sop-improvement-body">
                  <p>
                    <strong>Corrective Action:</strong> {item.correctiveAction}
                  </p>
                  <small>{item.verified}</small>
                </div>
              </div>
            ))
          )}
        </div>
      </WarehouseStaffPanel>
    </div>
  )
}
