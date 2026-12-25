import type { KpiDashboardResponse } from '../../kpi/kpiTypes'
import { useKpiTargetRevision } from '../../kpi/useKpiTargetRevision'
import { statusBadgeMap } from '../../kpi/kpiDisplay'
import { WarehouseIcon } from '../WarehouseIcons'
import { formatKpiValue } from '../../kpi/kpiCalculator'

export function KpiTargetsTable({
  dashboard,
  revision,
}: {
  dashboard: KpiDashboardResponse
  revision: ReturnType<typeof useKpiTargetRevision>
}) {
  return (
    <section className="wm-card">
      <div className="wm-card-head">
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>
            KPI Target & Benchmark Audit Specifications
          </h3>
          <p>
            KPI target benchmarks, threshold boundaries, and scoring weights are governed strictly
            by Central Operations Admin / Audit compliance. Warehouse Managers have view-only audit
            visibility.
          </p>
        </div>
        <div
          className="wm-status-pill wm-status-pill--warning"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '12px',
            padding: '6px 12px',
          }}
        >
          <WarehouseIcon name="shield" size={13} />
          <span>Admin / Audit Benchmark Governance</span>
        </div>
      </div>

      <div className="wm-table-wrap">
        <table className="wm-table">
          <thead>
            <tr>
              <th>KPI Name</th>
              <th>Facility</th>
              <th>Current</th>
              <th>Audit Target</th>
              <th>Good / Warning</th>
              <th>Weight</th>
              <th>Status</th>
              <th>Audit State</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {dashboard.metrics.map((m) => {
              const badge = statusBadgeMap[m.status]
              return (
                <tr key={m.definition.id}>
                  <td>
                    <strong>{m.definition.name}</strong>
                    <small className="wm-d-block wm-td-muted">{m.definition.formulaText}</small>
                  </td>
                  <td className="wm-td-muted">Central Warehouse (WH_001)</td>
                  <td>
                    <strong>{formatKpiValue(m.currentValue, m.definition.unit)}</strong>
                  </td>
                  <td>
                    <strong style={{ color: '#16a34a' }}>
                      {formatKpiValue(m.definition.targetValue, m.definition.unit)}
                    </strong>
                  </td>
                  <td className="wm-td-muted">
                    {m.definition.thresholds.good} / {m.definition.thresholds.warning}{' '}
                    {m.definition.unit}
                  </td>
                  <td>
                    <strong>{m.definition.weight}%</strong>
                  </td>
                  <td>
                    <span className={`wm-kpi-badge ${badge.cls}`}>{badge.label}</span>
                  </td>
                  <td>
                    <span
                      className="wm-status-pill wm-status-pill--approved"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '11px',
                      }}
                    >
                      <WarehouseIcon name="shield" size={10} />
                      Active · Locked
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="wm-btn wm-btn--outline wm-btn--xs"
                      onClick={() => revision.open(m.definition)}
                    >
                      Audit Specs 🔒
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
