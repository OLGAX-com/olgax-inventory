import { useWarehouse } from '../../data/warehouseStore'
import type { KpiAlert } from '../../kpi/kpiTypes'
import type { Dispatch, SetStateAction } from 'react'
import type { WarehousePage } from '../../types/warehouseTypes'

export function KpiAlertList({
  acknowledgedIds,
  setAcknowledgedIds,
  activeAlerts,
  onNavigate,
}: {
  acknowledgedIds: string[]
  setAcknowledgedIds: Dispatch<SetStateAction<string[]>>
  activeAlerts: KpiAlert[]
  onNavigate: (p: WarehousePage) => void
}) {
  const { isRealMode } = useWarehouse()

  return (
    <section className="wm-card">
      <div className="wm-card-head">
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Smart KPI Threshold Alerts</h3>
          <p>Automated operational alerts triggered when KPIs breach configured limits.</p>
        </div>
        {acknowledgedIds.length > 0 && (
          <button type="button" className="wm-link-btn" onClick={() => setAcknowledgedIds([])}>
            Reset acknowledged
          </button>
        )}
      </div>

      {activeAlerts.length === 0 ? (
        <div className="wm-inline-review-card" style={{ textAlign: 'center', padding: '28px' }}>
          <strong>All Warehouse KPI Alerts Cleared</strong>
          <span className="wm-td-muted">
            {isRealMode
              ? 'No KPI alerts provided by the service.'
              : 'No unacknowledged KPI threshold breaches right now.'}
          </span>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {activeAlerts.map((al) => (
            <div key={al.id} className="wm-inline-review-card">
              <div className="wm-card-head" style={{ alignItems: 'center' }}>
                <span
                  className={`wm-kpi-badge ${
                    al.severity === 'critical' ? 'wm-kpi-badge--red' : 'wm-kpi-badge--orange'
                  }`}
                >
                  {al.severity === 'critical' ? 'Critical Breach' : 'Threshold Warning'}
                </span>
                <small className="wm-td-muted">{al.triggeredAt}</small>
              </div>
              <strong style={{ fontSize: '13.5px' }}>{al.title}</strong>
              <p className="wm-td-muted" style={{ fontSize: '12px' }}>
                {al.detail}
              </p>
              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="wm-btn wm-btn--outline wm-btn--xs"
                  disabled={isRealMode}
                  onClick={() => setAcknowledgedIds((prev) => [...prev, al.id])}
                >
                  Acknowledge
                </button>
                <button
                  type="button"
                  className="wm-btn wm-btn--primary wm-btn--xs"
                  onClick={() => onNavigate(al.targetPage)}
                >
                  Inspect Module →
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
