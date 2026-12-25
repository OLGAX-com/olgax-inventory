import { formatKpiValue } from '../../../warehouse/kpi/kpiCalculator'
import type { KpiComputedMetric } from '../../../warehouse/kpi/kpiTypes'
import { StatusPill } from '../StatusPill'
import { statusPillMeta } from './staffKpi'

type Props = { metric: KpiComputedMetric; onInspect: () => void }

export function StaffKpiCard({ metric, onInspect }: Props) {
  const { definition } = metric
  const status = statusPillMeta[metric.status]
  const barWidth = Math.min(100, Math.max(0, metric.achievementPct ?? 0))
  return (
    <article className="ws-kpi-card">
      <div className="ws-kpi-card-top">
        <div>
          <span className="ws-kpi-cat-tag">{definition.category}</span>
          <h3>{definition.name}</h3>
        </div>
        <StatusPill colour={status.colour}>{status.label}</StatusPill>
      </div>

      <div className="ws-kpi-card-val-row">
        <div>
          <strong className="ws-kpi-big-num">
            {formatKpiValue(metric.currentValue, definition.unit)}
          </strong>
          <small className="ws-kpi-sub-meta">
            Target: {formatKpiValue(definition.targetValue, definition.unit)}
            {definition.direction === 'lower_is_better' ? ' (Lower is better)' : ''}
          </small>
        </div>
        <div style={{ textAlign: 'right' }}>
          <strong style={{ fontSize: '15px', color: 'var(--ws-fg)' }}>
            {metric.achievementPct === null ? '—' : `${metric.achievementPct.toFixed(1)}%`}
          </strong>
          <small className="ws-kpi-sub-meta">Achievement</small>
        </div>
      </div>

      <div className="ws-kpi-progress-track">
        <div
          className={`ws-kpi-progress-fill ${status.barCls}`}
          style={{ width: `${barWidth}%` }}
        />
      </div>

      <div className="ws-kpi-delta-row">
        <span>Prev: {formatKpiValue(definition.previousValue, definition.unit)}</span>
        <span
          className={
            metric.deltaImproved === null
              ? ''
              : metric.deltaImproved
                ? 'ws-kpi-delta-good'
                : 'ws-kpi-delta-bad'
          }
        >
          {metric.deltaValue === null
            ? 'No baseline delta'
            : `${metric.deltaValue > 0 ? '+' : ''}${metric.deltaValue.toFixed(2)} ${definition.unit} (${metric.deltaImproved ? 'Improved' : 'Declined'})`}
        </span>
      </div>

      <div className="ws-kpi-formula">
        <strong>Formula:</strong> {definition.formulaText}
      </div>

      <div className="ws-kpi-card-footer">
        <small>Updated {definition.lastUpdated}</small>
        <button type="button" className="ws-btn-secondary ws-kpi-xs-btn" onClick={onInspect}>
          Inspect Breakdown
        </button>
      </div>
    </article>
  )
}
