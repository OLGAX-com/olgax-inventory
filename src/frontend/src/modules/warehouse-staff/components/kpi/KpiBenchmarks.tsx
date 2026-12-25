import { formatKpiValue } from '../../../warehouse/kpi/kpiCalculator'
import type { KpiComputedMetric } from '../../../warehouse/kpi/kpiTypes'
import { StatusPill } from '../StatusPill'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'
import { statusPillMeta } from './staffKpi'

/** Staff can read the KPI targets. Only a manager or an administrator changes them. */
export function KpiBenchmarks({ metrics }: { metrics: KpiComputedMetric[] }) {
  return (
    <WarehouseStaffPanel
      title="Active Warehouse KPI Benchmarks & Thresholds"
      description="Target thresholds configured by Warehouse Management for shift & facility performance."
    >
      <div className="ws-table-container">
        <table className="ws-table">
          <thead>
            <tr>
              <th>KPI</th>
              <th>Category</th>
              <th>Target</th>
              <th>Good (Blue)</th>
              <th>Warning (Orange)</th>
              <th>Weight</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {metrics.map(({ definition, status }) => (
              <tr key={definition.id}>
                <td>
                  <strong>{definition.name}</strong>
                  <div className="ws-kpi-table-sub">{definition.formulaText}</div>
                </td>
                <td>{definition.category}</td>
                <td>
                  <strong>{formatKpiValue(definition.targetValue, definition.unit)}</strong>
                </td>
                <td>{formatKpiValue(definition.thresholds.good, definition.unit)}</td>
                <td>{formatKpiValue(definition.thresholds.warning, definition.unit)}</td>
                <td>{definition.weight}%</td>
                <td>
                  <StatusPill colour={statusPillMeta[status].colour}>
                    {statusPillMeta[status].label}
                  </StatusPill>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="ws-info-box" style={{ marginTop: '14px' }}>
        <span>🔒</span>
        <div>
          <strong>Role-Based Target Governance</strong>
          <p>
            Warehouse Staff monitor real-time floor targets and alerts. Target edits, weights, and
            KPI creation require Warehouse Manager or Administrator privileges.
          </p>
        </div>
      </div>
    </WarehouseStaffPanel>
  )
}
