import { useWarehouse } from '../../data/warehouseStore'
import type { ReactNode } from 'react'
import { formatKpiValue, formatLkr } from '../../kpi/kpiCalculator'
import type { KpiComputedMetric, KpiOperationalInputs, KpiTrendPoint } from '../../kpi/kpiTypes'

/** The value that fills a chart to its full height or width. */
const chartFullScale = {
  movementUnits: 2600,
  wastageLkr: 50_000,
  expiredLkr: 35_000,
  ordersPerHour: 22,
}
const movementBarHeight = 145

const percentOf = (value: number, fullScale: number) =>
  Math.min(100, Math.round((value / fullScale) * 100))
const movementHeight = (units: number) =>
  `${Math.min(movementBarHeight, Math.round((units / chartFullScale.movementUnits) * movementBarHeight))}px`

function zoneFillClass(capacityPercent: number) {
  if (capacityPercent >= 90) return 'wm-progress-fill--critical'
  if (capacityPercent >= 80) return 'wm-progress-fill--needs_improvement'
  return 'wm-progress-fill--target_achieved'
}

/** The ten Demo charts of the analytics tab. Real mode has no trend data for them yet. */
export function KpiAnalyticsCharts({
  trends,
  metrics,
  inputs,
}: {
  trends: KpiTrendPoint[]
  metrics: KpiComputedMetric[]
  inputs: KpiOperationalInputs
}) {
  const { zones } = useWarehouse()

  return (
    <div className="wm-kpi-charts-grid">
      <ChartCard
        title="1. Warehouse Performance Trends"
        description="Weighted KPI score vs 92% benchmark across selected period"
        badge={<span className="wm-context-pill">Score vs Target</span>}
      >
        <TrendColumns
          color="blue"
          trends={trends}
          value={(point) => point.overallScore}
          showTooltip
        />
      </ChartCard>

      <ChartCard
        title="2. Actual vs Target Performance"
        description="Achievement % across core warehouse KPIs"
      >
        <div className="wm-category-bar-list">
          {metrics.slice(0, 6).map(({ definition, currentValue, achievementPct, status }) => (
            <CategoryBar
              key={definition.id}
              label={definition.name}
              value={
                <span>
                  {formatKpiValue(currentValue, definition.unit)} /{' '}
                  {formatKpiValue(definition.targetValue, definition.unit)}
                </span>
              }
              fillClass={`wm-progress-fill--${status}`}
              percent={Math.min(100, achievementPct ?? 0)}
            />
          ))}
        </div>
      </ChartCard>

      <ChartCard
        title="3. Inventory Accuracy Trends"
        description="Cycle count vs system balance accuracy (%)"
      >
        <TrendColumns color="teal" trends={trends} value={(point) => point.inventoryAccuracy} />
      </ChartCard>

      <ChartCard
        title="4. Stock Movement Analysis"
        description="Inbound received vs outbound branch dispatches (units)"
      >
        <div className="wm-bars-row" style={{ height: '190px' }}>
          {trends.map((point) => (
            <div key={point.label} className="wm-bar-col">
              <div className="wm-bar-pair" style={{ height: '150px' }}>
                <div
                  className="wm-bar-seg wm-bar-seg--received"
                  style={{ height: movementHeight(point.receivedUnits) }}
                  title={`Received: ${point.receivedUnits}`}
                />
                <div
                  className="wm-bar-seg wm-bar-seg--issued"
                  style={{ height: movementHeight(point.dispatchedUnits) }}
                  title={`Dispatched: ${point.dispatchedUnits}`}
                />
              </div>
              <span className="wm-bar-day-label">{point.label}</span>
            </div>
          ))}
        </div>
      </ChartCard>

      <ChartCard
        title="5. Wastage & Damaged Stock Analysis"
        description="Monetary impact in LKR across reporting intervals"
        badge={
          <span className="wm-kpi-badge wm-kpi-badge--orange">
            {formatLkr(inputs.wastedInventoryValueLkr)}
          </span>
        }
      >
        <div className="wm-category-bar-list">
          {trends.map((point) => (
            <CategoryBar
              key={point.label}
              label={point.label}
              value={<strong>{formatLkr(point.wastageLkr)}</strong>}
              fillClass="wm-progress-fill--needs_improvement"
              percent={percentOf(point.wastageLkr, chartFullScale.wastageLkr)}
            />
          ))}
        </div>
      </ChartCard>

      <ChartCard
        title="6. Expired & Near-Expiry Analysis"
        description="At-risk perishable stock & FEFO exposure (LKR)"
        badge={
          <span className="wm-kpi-badge wm-kpi-badge--red">
            {formatLkr(inputs.expiredInventoryValueLkr)}
          </span>
        }
      >
        <div className="wm-category-bar-list">
          {trends.map((point) => (
            <CategoryBar
              key={point.label}
              label={point.label}
              value={<strong>{formatLkr(point.expiredLkr)}</strong>}
              fillClass="wm-progress-fill--critical"
              percent={percentOf(point.expiredLkr, chartFullScale.expiredLkr)}
            />
          ))}
        </div>
      </ChartCard>

      <ChartCard
        title="7. Warehouse Capacity Utilization"
        description="Live pallet occupancy across storage zones"
      >
        <div className="wm-category-bar-list">
          {zones.slice(0, 6).map((zone) => (
            <CategoryBar
              key={zone.id}
              label={zone.name}
              value={
                <strong>
                  {zone.occupiedPallets}/{zone.totalCapacity} ({zone.capacityPercent}%)
                </strong>
              }
              fillClass={zoneFillClass(zone.capacityPercent)}
              percent={zone.capacityPercent}
            />
          ))}
        </div>
      </ChartCard>

      <ChartCard
        title="8. Supplier Delivery Performance"
        description="On-time supplier arrival rate vs 92% SLA"
      >
        <TrendColumns color="blue" trends={trends} value={(point) => point.supplierOnTime} />
      </ChartCard>

      <ChartCard
        title="9. Order Fulfillment Performance"
        description="Branch replenishment orders fulfilled cleanly (%)"
      >
        <TrendColumns color="green" trends={trends} value={(point) => point.orderFulfillment} />
      </ChartCard>

      <ChartCard
        title="10. Warehouse Productivity Trends"
        description="Orders processed per labor hour (orders/hr)"
      >
        <TrendColumns
          color="purple"
          trends={trends}
          value={(point) => point.productivity}
          unit=""
          height={(value) => percentOf(value, chartFullScale.ordersPerHour)}
        />
      </ChartCard>
    </div>
  )
}

function ChartCard({
  title,
  description,
  badge,
  children,
}: {
  title: string
  description: string
  badge?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="wm-card">
      <div className="wm-card-head">
        <div>
          <h3 style={{ fontSize: '15px', fontWeight: 700 }}>{title}</h3>
          <p>{description}</p>
        </div>
        {badge}
      </div>
      {children}
    </section>
  )
}

function TrendColumns({
  color,
  trends,
  value,
  unit = '%',
  height = (amount) => amount,
  showTooltip = false,
}: {
  color: 'blue' | 'teal' | 'green' | 'purple'
  trends: KpiTrendPoint[]
  value: (point: KpiTrendPoint) => number
  unit?: string
  height?: (amount: number) => number
  showTooltip?: boolean
}) {
  return (
    <div className="wm-kpi-mini-bars">
      {trends.map((point) => {
        const amount = value(point)
        return (
          <div key={point.label} className="wm-kpi-mini-bar-col">
            <div className="wm-kpi-bar-track">
              <div
                className={`wm-kpi-bar-fill wm-kpi-bar-fill--${color}`}
                style={{ height: `${height(amount)}%` }}
                title={showTooltip ? `${point.label}: ${amount}%` : undefined}
              />
            </div>
            <strong>
              {amount}
              {unit}
            </strong>
            <small>{point.label}</small>
          </div>
        )
      })}
    </div>
  )
}

function CategoryBar({
  label,
  value,
  fillClass,
  percent,
}: {
  label: string
  value: ReactNode
  fillClass: string
  percent: number
}) {
  return (
    <div className="wm-category-bar-item">
      <div className="wm-category-bar-head">
        <span>{label}</span>
        {value}
      </div>
      <div className="wm-progress-bar">
        <div className={`wm-progress-fill ${fillClass}`} style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}
