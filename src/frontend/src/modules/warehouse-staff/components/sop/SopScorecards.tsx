import { useWarehouseStaff } from '../../data/warehouseStaffStore'

function badgeStyle(status: string) {
  if (status.includes('Critical')) return 'error'
  return status.includes('Improving') ? 'success' : 'warning'
}

export function SopScorecards() {
  const { sopScorecards, isRealMode } = useWarehouseStaff()
  return (
    <div className="ws-sop-scorecards-grid">
      {!sopScorecards.length && <p>No published department scores.</p>}
      {sopScorecards.map((card) => (
        <div key={card.department} className="ws-sop-scorecard">
          <div className="ws-sop-scorecard-top">
            <div className="ws-sop-scorecard-title-group">
              <span className="ws-sop-scorecard-icon">{card.symbol}</span>
              <div>
                <h4>{card.department}</h4>
                <p>{card.focus}</p>
              </div>
            </div>
            <span
              className={`ws-sop-scorecard-badge ws-sop-scorecard-badge--${badgeStyle(card.status)}`}
            >
              {card.status}
            </span>
          </div>

          <div className="ws-sop-scorecard-score-box">
            <div className="ws-sop-scorecard-score">
              {card.score}
              {card.maxScore && ' / ' + card.maxScore}
            </div>
            {isRealMode && (
              <small>
                {card.deductions} deducted · {card.restored} restored
              </small>
            )}
            <div className="ws-sop-scorecard-movement">{card.movement}</div>
          </div>

          <div className="ws-sop-scorecard-zones">
            {card.zones.split('\n').map((zone) => (
              <span key={zone} className="ws-sop-zone-tag">
                {zone}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
