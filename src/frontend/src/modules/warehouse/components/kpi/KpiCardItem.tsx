import type { KpiComputedMetric } from '../../kpi/kpiTypes'
import { statusBadgeMap } from '../../kpi/kpiDisplay'
import { formatKpiValue } from '../../kpi/kpiCalculator'

export function KpiCardItem({ metric, onEdit }: { metric: KpiComputedMetric; onEdit: () => void }) {
  const { definition, currentValue, achievementPct, deltaValue, deltaImproved, status } = metric
  const badge = statusBadgeMap[status]
  const barWidth = Math.min(100, Math.max(0, achievementPct ?? 0))

  return (
    <article className="wm-kpi-detail-card">
      <div className="wm-kpi-detail-head">
        <div>
          <span className="wm-kpi-cat-chip">{definition.category}</span>
          <h4>{definition.name}</h4>
        </div>
        <span className={`wm-kpi-badge ${badge.cls}`}>
          <span className="wm-status-dot" style={{ backgroundColor: badge.dot }} />
          {badge.label}
        </span>
      </div>

      <div className="wm-kpi-values-row">
        <div>
          <strong className="wm-kpi-main-val">
            {formatKpiValue(currentValue, definition.unit)}
          </strong>
          <small className="wm-d-block wm-td-muted">
            Target: {formatKpiValue(definition.targetValue, definition.unit)}
            {definition.direction === 'lower_is_better' ? ' (Lower is better)' : ''}
          </small>
        </div>

        <div style={{ textAlign: 'right' }}>
          <strong style={{ fontSize: '15px' }}>
            {achievementPct === null ? '—' : `${achievementPct.toFixed(1)}%`}
          </strong>
          <small className="wm-d-block wm-td-muted">Achievement</small>
        </div>
      </div>

      <div className="wm-progress-bar">
        <div
          className={`wm-progress-fill wm-progress-fill--${status}`}
          style={{ width: `${barWidth}%` }}
        />
      </div>

      <div className="wm-kpi-meta-split">
        <span>Prev: {formatKpiValue(definition.previousValue, definition.unit)}</span>
        <span
          className={
            deltaImproved === null ? 'wm-td-muted' : deltaImproved ? 'wm-text-green' : 'wm-text-red'
          }
          style={{ fontWeight: 600 }}
        >
          {deltaValue === null
            ? 'No delta'
            : `${deltaValue > 0 ? '+' : ''}${deltaValue.toFixed(2)} ${definition.unit} (${deltaImproved ? 'Improved' : 'Declined'})`}
        </span>
      </div>

      <div className="wm-kpi-formula-box">
        <strong>Formula:</strong> {definition.formulaText}
      </div>

      <div className="wm-kpi-card-foot">
        <small className="wm-td-muted">Updated: {definition.lastUpdated}</small>
        <button
          type="button"
          className="wm-link-btn"
          onClick={onEdit}
          title="Benchmark governed by Operations Audit"
        >
          Audit Target 🔒
        </button>
      </div>
    </article>
  )
}
