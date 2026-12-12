import { useEffect, useId, useRef, useState } from 'react'
import { AdminIcon } from './AdminIcon'
import type { AdminDashboardData } from '../types/types'

export function InventoryMovement({ data }: { data: AdminDashboardData }) {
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
      <figure className="av-admin-chart">
        <figcaption className="av-admin-chart-heading">
          <div><h2 id={titleId}>Inventory movement</h2><p>Inventory movement trend</p></div>
          <span className="av-admin-period" role="group" aria-label="Illustrative period: last 30 days. Period selection is unavailable in this demo." title="Period selection is unavailable in this demo. Only the fictional last-30-days preview is shown.">Last 30 days<AdminIcon name="periodChevron" /></span>
        </figcaption>
        <div ref={viewport} className="av-admin-chart-viewport" style={{ height: 205 * scale }} aria-hidden="true">
          {/* Keep the exported line at 528 × 308. Scale its whole plot wrapper,
              preserving its alignment with the original Figma bar positions. */}
          <div className="av-admin-chart-native" style={{ transform: `scale(${scale})` }}>
            {[34, 77, 120, 163].map(top => <span key={top} className="av-admin-chart-grid" style={{ top }} />)}
            {data.movementSamples.map((height, index) => <span key={index} className="av-admin-chart-bar" style={{ left: 37 + index * 39, top: 199 - height, height }} />)}
            <AdminIcon name="trend" className="av-admin-chart-trend" />
          </div>
        </div>
        <div className="av-admin-chart-dates" aria-hidden="true"><span>Sep 19</span><span>Oct 1</span><span>Oct 18</span></div>
        <p className="av-dashboard-sr-only">Fictional last-30-days trend illustration. The bars and trend line are illustrative, not measured inventory quantities.</p>
      </figure>
      <aside className="av-admin-stock-flow" aria-label="Fictional stock flow summary">
        <h3>STOCK FLOW</h3><strong>{data.stockFlowChangePercent > 0 ? '+' : ''}{data.stockFlowChangePercent}%</strong><p>Stock movement</p>
        <div><AdminIcon name="activity" /><b>{data.todayMovements.toLocaleString('en-LK')}</b></div><p>Movements</p>
      </aside>
    </section>
  )
}
