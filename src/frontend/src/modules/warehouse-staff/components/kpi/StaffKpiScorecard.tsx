import type { KpiComputedMetric } from '../../../warehouse/kpi/kpiTypes'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'
import { StaffKpiCard } from './StaffKpiCard'
import type { KpiFilter } from './staffKpi'

type Props = {
  metrics: KpiComputedMetric[]
  filter: KpiFilter
  onFilterChange: (values: Partial<KpiFilter>) => void
  onInspect: (metric: KpiComputedMetric) => void
}

export function StaffKpiScorecard({ metrics, filter, onFilterChange, onInspect }: Props) {
  return (
    <WarehouseStaffPanel
      title="Staff & Facility KPI Breakdown"
      description="Live figures derived from barcode scans, shift task completion, exception logs, bin relocations, and stock balances."
      extra={
        <div className="ws-kpi-legend">
          <span className="ws-pill ws-pill--green">Target Achieved</span>
          <span className="ws-pill ws-pill--blue">Good</span>
          <span className="ws-pill ws-pill--amber">Needs Improvement</span>
          <span className="ws-pill ws-pill--red">Critical</span>
        </div>
      }
    >
      <div className="ws-kpi-search-row">
        <input
          type="text"
          className="ws-kpi-input ws-kpi-input--grow"
          placeholder="Search KPI name, formula, or operational area…"
          value={filter.search}
          onChange={(e) => onFilterChange({ search: e.target.value })}
        />
        <select
          className="ws-kpi-select"
          value={filter.status}
          onChange={(e) => onFilterChange({ status: e.target.value as KpiFilter['status'] })}
          aria-label="Filter KPIs by status"
        >
          <option value="All">All performance statuses</option>
          <option value="target_achieved">Green · Target Achieved</option>
          <option value="good">Blue · Good</option>
          <option value="needs_improvement">Orange · Needs Improvement</option>
          <option value="critical">Red · Critical</option>
        </select>
      </div>

      {metrics.length === 0 ? (
        <div className="ws-info-box">
          <span>🔍</span>
          <div>
            <strong>No KPIs Match Filter</strong>
            <p>Clear your search query or switch scope to View All Warehouse KPIs.</p>
          </div>
        </div>
      ) : (
        <div className="ws-kpi-cards-grid">
          {metrics.map((metric) => (
            <StaffKpiCard
              key={metric.definition.id}
              metric={metric}
              onInspect={() => onInspect(metric)}
            />
          ))}
        </div>
      )}
    </WarehouseStaffPanel>
  )
}
