import { useWarehouse } from '../../data/warehouseStore'
import { splitZones } from './sopSummary'

export function SopScorecards() {
  const { sopScorecards } = useWarehouse()

  return (
    <div>
      <div className="wm-card-head" style={{ marginBottom: '12px', alignItems: 'center' }}>
        <h3 style={{ fontSize: '18px', fontWeight: 700 }}>Department SOP scores</h3>
        <span className="wm-td-muted">{sopScorecards.length} departments · 10 zones</span>
      </div>

      <div className="wm-sop-scorecards-grid">
        {sopScorecards.map((card) => (
          <div key={card.department} className="wm-sop-scorecard">
            <div className="wm-card-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '18px' }}>{card.symbol}</span>
                <strong style={{ fontSize: '14px' }}>{card.department}</strong>
              </div>
              <span className="wm-td-muted">{card.status}</span>
            </div>
            <div className="wm-text-primary" style={{ fontSize: '22px', fontWeight: 700 }}>
              {card.score} / {card.maxScore}
            </div>
            <div className="wm-sop-zones-list">
              {splitZones(card.zones).map((zoneLine) => (
                <span key={zoneLine}>{zoneLine}</span>
              ))}
            </div>
            <div className="wm-sop-scorecard-meta">
              <p className="wm-td-muted">
                {card.maxScore} base − {card.deductions} deductions + {card.restored} restored
              </p>
              <p style={{ fontSize: '11.5px', color: 'var(--wm-text-secondary)' }}>
                Focus: {card.keyFocus}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
