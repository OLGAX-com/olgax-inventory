import { MetricCard } from '../MetricCard'
import type { Dispatch, SetStateAction } from 'react'
import type { KpiAlert, KpiDashboardResponse } from '../../kpi/kpiTypes'
import type { StorageZone } from '../../types/warehouseTypes'
import { WarehouseIcon } from '../WarehouseIcons'

export function KpiSummaryCards({
  selectedZone,
  dashboard,
  achievedCount,
  attentionCount,
  setActiveTab,
  activeAlerts,
}: {
  selectedZone: StorageZone | null
  dashboard: KpiDashboardResponse
  achievedCount: number
  attentionCount: number
  setActiveTab: Dispatch<SetStateAction<'scorecard' | 'analytics' | 'targets' | 'alerts'>>
  activeAlerts: KpiAlert[]
}) {
  return (
    <div className="wm-metrics-grid">
      <MetricCard
        tone="blue"
        title={
          selectedZone
            ? `${selectedZone.name.split('·')[0].trim()} Department Score`
            : 'Overall Warehouse Score'
        }
        value={dashboard.overallScore === null ? '—' : `${dashboard.overallScore.toFixed(1)}%`}
        foot={
          selectedZone
            ? `Evaluated across ${selectedZone.category} department metrics`
            : `Weighted score across ${dashboard.metrics.filter((m) => m.definition.active).length} active KPIs`
        }
        icon="kpi"
      />

      <MetricCard
        tone="green"
        title="Targets Achieved"
        value={String(achievedCount).padStart(2, '0')}
        foot={
          selectedZone
            ? `${selectedZone.code} metrics meeting benchmark target`
            : 'KPIs meeting or exceeding configured target'
        }
        icon="check"
      />

      <MetricCard
        tone="amber"
        title="Needs Attention"
        value={String(attentionCount).padStart(2, '0')}
        foot={
          selectedZone
            ? `${selectedZone.code} metrics requiring improvement`
            : 'Orange or Critical status requiring action'
        }
        icon="exceptions"
      />

      <button
        type="button"
        className="wm-metric-card wm-metric-card--red wm-metric-card--clickable"
        onClick={() => setActiveTab('alerts')}
      >
        <div className="wm-metric-head">
          <span className="wm-metric-title">Smart KPI Alerts</span>
          <span className="wm-metric-svg-icon wm-metric-svg-icon--red">
            <WarehouseIcon name="bell" size={22} />
          </span>
        </div>
        <div className="wm-metric-val-row">
          <span className="wm-metric-val">{String(activeAlerts.length).padStart(2, '0')}</span>
        </div>
        <span className="wm-metric-foot">Click to review triggered threshold alerts</span>
      </button>
    </div>
  )
}
