import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import type { WarehouseStaffPage } from '../../types/warehouseStaffTypes'
import type { KpiAlert } from '../../../warehouse/kpi/kpiTypes'
import { StatusPill } from '../StatusPill'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'
import { alertDestination } from './staffKpi'

type Props = {
  alerts: KpiAlert[]
  onAcknowledge: (alertIds: string[]) => void
  navigate: (page: WarehouseStaffPage) => void
}

export function KpiShiftAlerts({ alerts, onAcknowledge, navigate }: Props) {
  const { isRealMode } = useWarehouseStaff()
  return (
    <WarehouseStaffPanel
      title="Smart Operational Alerts"
      description="Triggered automatically when shelf accuracy, expiry, space, wastage, or dispatch thresholds drift."
      extra={
        !isRealMode && alerts.length > 0 ? (
          <button
            type="button"
            className="ws-btn-secondary ws-kpi-xs-btn"
            onClick={() => onAcknowledge(alerts.map((alert) => alert.id))}
          >
            Acknowledge All
          </button>
        ) : undefined
      }
    >
      {alerts.length === 0 ? (
        <div className="ws-info-box">
          <span>✓</span>
          <div>
            <strong>No Active Shift Alerts</strong>
            <p>
              {isRealMode
                ? 'No KPI alerts returned.'
                : 'All monitored warehouse thresholds are currently clear or acknowledged.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="ws-kpi-alert-list">
          {alerts.map((alert) => {
            const destination = alertDestination(alert.kpiCode)
            return (
              <div key={alert.id} className="ws-kpi-alert-card">
                <div className="ws-kpi-alert-top">
                  <StatusPill colour={alert.severity === 'critical' ? 'red' : 'amber'}>
                    {alert.severity === 'critical' ? 'Critical Breach' : 'Threshold Warning'}
                  </StatusPill>
                  <small>{alert.triggeredAt}</small>
                </div>
                <strong>{alert.title}</strong>
                <p>{alert.detail}</p>
                <div className="ws-kpi-alert-actions">
                  {!isRealMode && (
                    <button
                      type="button"
                      className="ws-btn-secondary ws-kpi-xs-btn"
                      onClick={() => onAcknowledge([alert.id])}
                    >
                      Acknowledge
                    </button>
                  )}
                  <button
                    type="button"
                    className="ws-btn-primary ws-kpi-xs-btn"
                    onClick={() => navigate(destination.page)}
                  >
                    {destination.actionLabel} →
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </WarehouseStaffPanel>
  )
}
