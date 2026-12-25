import { useEffect, useId, useRef, useState } from 'react'
import { AdminIcon } from './AdminIcon'
import type { AdminDashboardData } from '../types/types'

export function InventoryMovement({ data }: { data: AdminDashboardData }) {
  const hasMovementData = data.movementSamples.available && data.movementSamples.value !== null
  const viewport = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const titleId = useId()
  useEffect(() => {
    const element = viewport.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / 528))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return (
    <section className="av-admin-movement" aria-labelledby={titleId}>
      <figure className={`av-admin-chart${hasMovementData ? '' : ' is-unavailable'}`}>
        <figcaption className="av-admin-chart-heading">
          <div>
            <h2 id={titleId}>Inventory movement</h2>
            <p>
              {hasMovementData
                ? 'Illustrative inventory movement trend'
                : 'Movement trend unavailable'}
            </p>
          </div>
          <span
            className="av-admin-period"
            aria-label={
              hasMovementData ? 'Illustrative period: last 30 days' : 'Reporting period unavailable'
            }
          >
            {hasMovementData ? 'Last 30 days' : 'Unavailable'}
            {hasMovementData && <AdminIcon name="periodChevron" />}
          </span>
        </figcaption>
        {hasMovementData ? (
          <>
            <div
              ref={viewport}
              className="av-admin-chart-viewport"
              style={{ height: 205 * scale }}
              aria-hidden="true"
            >
              {/* Keep the exported line at 528 × 308. Scale its whole plot wrapper,
              preserving its alignment with the original Figma bar positions. */}
              <div className="av-admin-chart-native" style={{ transform: `scale(${scale})` }}>
                {[34, 77, 120, 163].map((top) => (
                  <span key={top} className="av-admin-chart-grid" style={{ top }} />
                ))}
                {data.movementSamples.value!.map((height, index) => (
                  <span
                    key={index}
                    className="av-admin-chart-bar"
                    style={{ left: 37 + index * 39, top: 199 - height, height }}
                  />
                ))}
                <AdminIcon name="trend" className="av-admin-chart-trend" />
              </div>
            </div>
            <div className="av-admin-chart-dates" aria-hidden="true">
              <span>Sep 19</span>
              <span>Oct 1</span>
              <span>Oct 18</span>
            </div>
            <p className="av-dashboard-sr-only">{data.movementSamples.note}</p>
          </>
        ) : (
          <p className="av-admin-unavailable" role="status">
            {data.movementSamples.note}
          </p>
        )}
      </figure>
      <aside className="av-admin-stock-flow is-unavailable" aria-label="Stock flow summary">
        <h3>STOCK FLOW</h3>
        <strong>
          {data.stockFlowChangePercent.available && data.stockFlowChangePercent.value !== null
            ? `${data.stockFlowChangePercent.value > 0 ? '+' : ''}${data.stockFlowChangePercent.value}%`
            : 'Unavailable'}
        </strong>
        <p>{data.stockFlowChangePercent.note}</p>
        <div>
          <AdminIcon name="activity" />
          <b>
            {data.todayMovements.available && data.todayMovements.value !== null
              ? data.todayMovements.value.toLocaleString('en-LK')
              : 'Unavailable'}
          </b>
        </div>
        <p>{data.todayMovements.note}</p>
      </aside>
    </section>
  )
}
