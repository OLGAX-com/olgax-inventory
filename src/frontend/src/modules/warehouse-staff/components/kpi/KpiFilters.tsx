import type { Dispatch, SetStateAction } from 'react'
import type { KpiDateFilter, KpiPeriodPreset } from '../../../warehouse/kpi/kpiTypes'
import type { KpiScope } from './staffKpi'

const periods: KpiPeriodPreset[] = ['daily', 'weekly', 'monthly', 'quarterly', 'yearly', 'custom']

type Props = {
  filter: KpiDateFilter
  setFilter: Dispatch<SetStateAction<KpiDateFilter>>
  scope: KpiScope
  onScopeChange: (scope: KpiScope) => void
  shiftCount: number
  totalCount: number
}

export function KpiFilters({
  filter,
  setFilter,
  scope,
  onScopeChange,
  shiftCount,
  totalCount,
}: Props) {
  const change = (values: Partial<KpiDateFilter>) =>
    setFilter((current) => ({ ...current, ...values }))
  return (
    <div className="ws-kpi-filter-bar">
      <div className="ws-kpi-pill-group">
        {periods.map((period) => (
          <button
            key={period}
            type="button"
            className={`ws-kpi-period-btn ${filter.preset === period ? 'active' : ''}`}
            onClick={() => change({ preset: period })}
          >
            {period.charAt(0).toUpperCase() + period.slice(1)}
          </button>
        ))}
      </div>

      <div className="ws-kpi-scope-controls">
        {filter.preset === 'custom' && (
          <>
            <input
              type="date"
              className="ws-kpi-input"
              value={filter.customFrom}
              onChange={(e) => change({ customFrom: e.target.value })}
              aria-label="Custom range start"
            />
            <span className="ws-kpi-muted-inline">to</span>
            <input
              type="date"
              className="ws-kpi-input"
              value={filter.customTo}
              onChange={(e) => change({ customTo: e.target.value })}
              aria-label="Custom range end"
            />
          </>
        )}

        <select
          className="ws-kpi-select"
          value={scope}
          onChange={(e) => onScopeChange(e.target.value as KpiScope)}
          aria-label="KPI view scope"
        >
          <option value="shift_focus">Staff Shift Focus KPIs ({shiftCount})</option>
          <option value="all_warehouse">All Warehouse KPIs ({totalCount})</option>
        </select>
      </div>
    </div>
  )
}
