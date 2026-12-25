import type { Dispatch, SetStateAction } from 'react'
import { WarehouseIcon } from '../WarehouseIcons'

export function StockMovementChart({
  period,
  setPeriod,
  hoveredBar,
  chartScaleMax,
  bars,
  setHoveredBar,
}: {
  period: '10d' | '7d' | '30d'
  setPeriod: Dispatch<SetStateAction<'10d' | '7d' | '30d'>>
  hoveredBar: { day: string; received: number; issued: number } | null
  chartScaleMax: number
  bars: { day: string; received: number; issued: number }[]
  setHoveredBar: Dispatch<SetStateAction<{ day: string; received: number; issued: number } | null>>
}) {
  return (
    <section className="wm-card" aria-label="Warehouse Stock Movement">
      <div className="wm-card-head">
        <h3>Warehouse Stock Movement</h3>
        <div className="wm-chart-controls">
          <div className="wm-period-select-wrap">
            <WarehouseIcon name="calendar" size={20} className="wm-td-muted" />
            <select
              className="wm-period-select"
              value={period}
              onChange={(e) => setPeriod(e.target.value as '10d' | '7d' | '30d')}
              aria-label="Select movement timeframe"
            >
              <option value="10d">Last 10 Days</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
            </select>
          </div>
          <div className="wm-chart-legend-stack">
            <div className="wm-legend-dot-row">
              <span className="wm-legend-dot wm-legend-dot--received" />
              <span>Stock Received</span>
            </div>
            <div className="wm-legend-dot-row">
              <span className="wm-legend-dot wm-legend-dot--issued" />
              <span>Stock Issued</span>
            </div>
          </div>
        </div>
      </div>

      <div className="wm-bar-chart-area">
        {hoveredBar && (
          <div className="wm-chart-tooltip">
            <strong>{hoveredBar.day}</strong>
            <span>Received: {hoveredBar.received.toLocaleString()} units</span>
            <span>Issued: {hoveredBar.issued.toLocaleString()} units</span>
          </div>
        )}

        <div className="wm-y-gridlines" aria-hidden="true">
          <div className="wm-y-gridline">
            <span>{chartScaleMax}</span>
          </div>
          <div className="wm-y-gridline">
            <span>{Math.round((chartScaleMax * 2) / 3)}</span>
          </div>
          <div className="wm-y-gridline">
            <span>{Math.round(chartScaleMax / 3)}</span>
          </div>
          <div className="wm-y-gridline" />
        </div>

        <div className="wm-bars-row">
          {bars.map((item) => (
            <div
              key={item.day}
              className="wm-bar-col"
              onMouseEnter={() => setHoveredBar(item)}
              onMouseLeave={() => setHoveredBar(null)}
            >
              <div className="wm-bar-pair">
                <div
                  className="wm-bar-seg wm-bar-seg--received"
                  style={{
                    height: `${Math.max(item.received > 0 ? 6 : 0, Math.min(198, Math.round((item.received / chartScaleMax) * 198)))}px`,
                  }}
                />
                <div
                  className="wm-bar-seg wm-bar-seg--issued"
                  style={{
                    height: `${Math.max(item.issued > 0 ? 6 : 0, Math.min(198, Math.round((item.issued / chartScaleMax) * 198)))}px`,
                  }}
                />
              </div>
              <span className="wm-bar-day-label">{item.day}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
