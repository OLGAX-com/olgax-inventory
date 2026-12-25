import type { Dispatch, SetStateAction } from 'react'
import type { KpiCategory, KpiComputedMetric, KpiStatus } from '../../kpi/kpiTypes'
import { useKpiTargetRevision } from '../../kpi/useKpiTargetRevision'
import type { StorageZone } from '../../types/warehouseTypes'
import { WarehouseIcon } from '../WarehouseIcons'
import { KpiCardItem } from './KpiCardItem'

export function KpiScorecard({
  selectedZone,
  searchQuery,
  setSearchQuery,
  categoryFilter,
  setCategoryFilter,
  statusFilter,
  setStatusFilter,
  filteredMetrics,
  revision,
}: {
  selectedZone: StorageZone | null
  searchQuery: string
  setSearchQuery: Dispatch<SetStateAction<string>>
  categoryFilter: 'All' | KpiCategory
  setCategoryFilter: Dispatch<SetStateAction<'All' | KpiCategory>>
  statusFilter: 'All' | KpiStatus
  setStatusFilter: Dispatch<SetStateAction<'All' | KpiStatus>>
  filteredMetrics: KpiComputedMetric[]
  revision: ReturnType<typeof useKpiTargetRevision>
}) {
  return (
    <section className="wm-card">
      <div className="wm-card-head" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>
            {selectedZone
              ? `${selectedZone.name} — KPI Performance Cards`
              : 'Warehouse KPI Performance Cards'}
          </h3>
          <p>
            {selectedZone
              ? `Evaluated for Department ${selectedZone.code} (${selectedZone.category}) based on department stock counts, capacity utilization (${selectedZone.capacityPercent}%), and zone exceptions.`
              : 'Calculated automatically from warehouse stock counts, branch requests, adjustments, capacity, and exception logs.'}
          </p>
        </div>
        <div className="wm-kpi-legend-row">
          <span className="wm-kpi-badge wm-kpi-badge--green">Green · Target Achieved</span>
          <span className="wm-kpi-badge wm-kpi-badge--blue">Blue · Good</span>
          <span className="wm-kpi-badge wm-kpi-badge--orange">Orange · Needs Improvement</span>
          <span className="wm-kpi-badge wm-kpi-badge--red">Red · Critical</span>
        </div>
      </div>

      <div className="wm-filter-grid">
        <div className="wm-filter-field">
          <label>Search KPIs or formulas</label>
          <div className="wm-search-wrap">
            <WarehouseIcon name="search" size={14} className="wm-search-icon" />
            <input
              type="text"
              placeholder="Search Inventory Accuracy, Wastage, Productivity…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="wm-filter-field">
          <label>Category</label>
          <select
            className="wm-select"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'All' | KpiCategory)}
          >
            <option value="All">All categories</option>
            <option value="Accuracy">Accuracy</option>
            <option value="Availability">Availability</option>
            <option value="Fulfillment">Fulfillment</option>
            <option value="Cost & Loss">Cost & Loss</option>
            <option value="Operations">Operations</option>
          </select>
        </div>

        <div className="wm-filter-field">
          <label>Performance Status</label>
          <select
            className="wm-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'All' | KpiStatus)}
          >
            <option value="All">All statuses</option>
            <option value="target_achieved">Target Achieved (Green)</option>
            <option value="good">Good (Blue)</option>
            <option value="needs_improvement">Needs Improvement (Orange)</option>
            <option value="critical">Critical (Red)</option>
          </select>
        </div>
      </div>

      {filteredMetrics.length === 0 ? (
        <div className="wm-inline-review-card" style={{ textAlign: 'center', padding: '32px' }}>
          <strong>No KPIs match the selected filters</strong>
          <span className="wm-td-muted">Try clearing your search or status filter.</span>
        </div>
      ) : (
        <div className="wm-kpi-cards-grid">
          {filteredMetrics.map((m) => (
            <KpiCardItem
              key={m.definition.id}
              metric={m}
              onEdit={() => revision.open(m.definition)}
            />
          ))}
        </div>
      )}
    </section>
  )
}
