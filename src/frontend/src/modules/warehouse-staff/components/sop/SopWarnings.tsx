import { demoSopWarnings } from '../../data/demo/sop'
import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'
import type { FindingActions } from './findingActions'
import { summariseFindings } from './findingRules'

export function SopWarnings({ onSubmitEvidence }: Pick<FindingActions, 'onSubmitEvidence'>) {
  const { sopFindings, acknowledgeSopFinding, isRealMode } = useWarehouseStaff()
  const { warnings } = summariseFindings(sopFindings)

  function openDemoWarning(sop: string) {
    const finding = sopFindings.find((item) => item.reference.includes(sop))
    if (finding) onSubmitEvidence(finding)
  }

  return (
    <div className="ws-sop-warnings-content ws-fade-in">
      <WarehouseStaffPanel
        title={'Active SOP audit warnings (' + (isRealMode ? warnings.length : 3) + ')'}
        description="Review warnings and record the corrective action taken."
      >
        <div className="ws-sop-warnings-list">
          {isRealMode ? (
            warnings.length ? (
              warnings.map((finding) => (
                <div key={finding.id} className="ws-sop-warning-card">
                  <strong>
                    {finding.status} · {finding.title}
                  </strong>
                  <p>
                    {finding.department} · {finding.zone}
                  </p>
                  <p>{finding.containmentAction}</p>
                  <button
                    type="button"
                    className="ws-btn ws-btn--outline"
                    onClick={() => void acknowledgeSopFinding(finding.id)}
                  >
                    Acknowledge
                  </button>
                  <button
                    type="button"
                    className="ws-btn ws-btn--primary"
                    onClick={() => onSubmitEvidence(finding)}
                  >
                    Submit evidence
                  </button>
                </div>
              ))
            ) : (
              <p>No active warnings.</p>
            )
          ) : (
            demoSopWarnings.map((warning) => (
              <div
                key={warning.sop}
                className={`ws-sop-warning-card ${warning.critical ? 'ws-sop-warning-card--critical' : ''}`.trim()}
              >
                <div className="ws-sop-warning-head">
                  <span
                    className={`ws-sop-warning-badge ${warning.critical ? 'ws-sop-warning-badge--critical' : ''}`.trim()}
                  >
                    {warning.badge}
                  </span>
                  <strong>
                    {warning.sop} · {warning.title}
                  </strong>
                </div>
                <p>{warning.detail}</p>
                <div className="ws-sop-warning-foot">
                  <span>{warning.place}</span>
                  <button
                    type="button"
                    className={`ws-btn ws-btn--${warning.critical ? 'primary' : 'outline'} ws-btn--sm`}
                    onClick={() => openDemoWarning(warning.sop)}
                  >
                    {warning.action} →
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </WarehouseStaffPanel>
    </div>
  )
}
