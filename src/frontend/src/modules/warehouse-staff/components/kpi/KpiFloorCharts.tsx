import { formatKpiValue, formatLkr } from '../../../warehouse/kpi/kpiCalculator'
import type {
  KpiComputedMetric,
  KpiDashboardResponse,
  KpiOperationalInputs,
} from '../../../warehouse/kpi/kpiTypes'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'
import { ExpiryMonitor } from './ExpiryMonitor'
import { statusPillMeta } from './staffKpi'
import { TrendBars } from './TrendBars'

/** The value that fills a bar completely. */
const unitsScale = 2600
const wastageScaleLkr = 50_000
const ordersPerHourScale = 25

const barHeight = (value: number, scale: number) => Math.min(100, Math.round((value / scale) * 100))

type PercentKey =
  'overallScore' | 'inventoryAccuracy' | 'spaceUtilization' | 'supplierOnTime' | 'orderFulfillment'

type Props = {
  dashboard: KpiDashboardResponse
  shiftMetrics: KpiComputedMetric[]
  inputs?: KpiOperationalInputs
}

export function KpiFloorCharts({ dashboard, shiftMetrics, inputs }: Props) {
  const { trends } = dashboard
  const percentPoints = (key: PercentKey) =>
    trends.map((point) => ({
      label: point.label,
      value: `${point[key]}%`,
      heightPct: point[key],
    }))

  return (
    <div className="ws-kpi-charts-grid">
      <TrendBars
        title="1. Warehouse Performance Trend"
        description="Overall weighted KPI score across selected dates"
        colour="blue"
        points={percentPoints('overallScore')}
      />

      <WarehouseStaffPanel
        title="2. Actual vs Target (Shift KPIs)"
        description="Progress toward daily & monthly targets"
      >
        <div className="ws-kpi-horiz-list">
          {shiftMetrics.slice(0, 6).map((metric) => (
            <div key={metric.definition.id} className="ws-kpi-horiz-item">
              <div className="ws-kpi-horiz-head">
                <span>{metric.definition.name}</span>
                <strong>
                  {formatKpiValue(metric.currentValue, metric.definition.unit)} /{' '}
                  {formatKpiValue(metric.definition.targetValue, metric.definition.unit)}
                </strong>
              </div>
              <div className="ws-kpi-progress-track">
                <div
                  className={`ws-kpi-progress-fill ${statusPillMeta[metric.status].barCls}`}
                  style={{ width: `${Math.min(100, metric.achievementPct ?? 0)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </WarehouseStaffPanel>

      <TrendBars
        title="3. Inventory Accuracy Trend"
        description="Cycle count verification vs ledger balance (%)"
        colour="teal"
        points={percentPoints('inventoryAccuracy')}
      />

      <WarehouseStaffPanel
        title="4. Inbound vs Dispatched Units"
        description="Floor put-away & outbound fulfillment volume"
      >
        <div className="ws-kpi-bars-row">
          {trends.map((point) => (
            <div key={point.label} className="ws-kpi-bar-col">
              <div className="ws-kpi-pair-well">
                <div
                  className="ws-kpi-bar-colfill ws-kpi-bar--blue"
                  style={{
                    height: `${barHeight(point.receivedUnits, unitsScale)}%`,
                    width: '10px',
                  }}
                  title={`Inbound: ${point.receivedUnits}`}
                />
                <div
                  className="ws-kpi-bar-colfill ws-kpi-bar--green"
                  style={{
                    height: `${barHeight(point.dispatchedUnits, unitsScale)}%`,
                    width: '10px',
                  }}
                  title={`Dispatched: ${point.dispatchedUnits}`}
                />
              </div>
              <strong>{point.dispatchedUnits}</strong>
              <small>{point.label}</small>
            </div>
          ))}
        </div>
      </WarehouseStaffPanel>

      <WarehouseStaffPanel
        title="5. Wastage & Damaged Stock"
        description="LKR wastage impact recorded on the floor"
      >
        <div className="ws-kpi-horiz-list">
          {trends.map((point) => {
            const wastagePct = inputs
              ? (point.wastageLkr / Math.max(1, inputs.totalHandledInventoryValueLkr)) * 100
              : null
            return (
              <div key={point.label} className="ws-kpi-horiz-item">
                <div className="ws-kpi-horiz-head">
                  <span>
                    {point.label}
                    {wastagePct !== null && ' · ' + wastagePct.toFixed(2) + '% of handled stock'}
                  </span>
                  <strong>{formatLkr(point.wastageLkr)}</strong>
                </div>
                <div className="ws-kpi-progress-track">
                  <div
                    className="ws-kpi-progress-fill ws-kpi-fill--orange"
                    style={{
                      width: `${barHeight(point.wastageLkr, wastageScaleLkr)}%`,
                    }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </WarehouseStaffPanel>

      <ExpiryMonitor sourceAvailable={dashboard.dataSourceAvailable} />

      <TrendBars
        title="7. Warehouse Space Utilization"
        description="Bay occupancy across active floor zones"
        colour="purple"
        points={percentPoints('spaceUtilization')}
      />

      <TrendBars
        title="8. Supplier Delivery SLA Trend"
        description="Receiving docks on-time PO arrivals"
        colour="green"
        points={percentPoints('supplierOnTime')}
      />

      <TrendBars
        title="9. Order Fulfillment Trend"
        description="Orders picked & packed completely"
        colour="blue"
        points={percentPoints('orderFulfillment')}
      />

      <TrendBars
        title="10. Shift Productivity Trend"
        description="Processed orders per labor hour"
        colour="teal"
        points={trends.map((point) => ({
          label: point.label,
          value: String(point.productivity),
          heightPct: barHeight(point.productivity, ordersPerHourScale),
        }))}
      />
    </div>
  )
}
