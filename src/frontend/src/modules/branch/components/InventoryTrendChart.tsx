import { useId, useMemo, useState } from 'react'
import { thirtyDayTrend } from '../data/demoBranch'
import { BranchHomeIcon } from './BranchHomeIcon'

import type { Entry } from '../real/branchApi'

type Datum = { day: string; received: number; issued: number }
const WIDTH = 660,
  HEIGHT = 220,
  PADDING = 8,
  CEILING = 3000

const getCoords = (values: Datum[], key: 'received' | 'issued', ceiling: number) =>
  values.map((p, index) => ({
    x: PADDING + (index / (values.length - 1 || 1)) * (WIDTH - PADDING * 2),
    y: HEIGHT - (p[key] / ceiling) * (HEIGHT - 5),
  }))

function curvedPath(points: { x: number; y: number }[]) {
  if (!points.length) return ''
  return points.reduce((path, p, i) => {
    if (i === 0) return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
    const prev = points[i - 1],
      next = points[i + 1] ?? p,
      before = points[i - 2] ?? prev
    const c1x = prev.x + (p.x - before.x) / 6
    const c1y = prev.y + (p.y - before.y) / 6
    const c2x = p.x - (next.x - prev.x) / 6
    const c2y = p.y - (next.y - prev.y) / 6
    return `${path} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
  }, '')
}

export function InventoryTrendChart({ entries }: { entries?: Entry[] } = {}) {
  const [period, setPeriod] = useState<'7' | '10' | '30'>('10')
  const [hoverIndex, setHoverIndex] = useState<number | null>(null)
  const gradientId = useId().replace(/:/g, '')
  const values = useMemo(() => {
    if (!entries) return thirtyDayTrend.slice(-Number(period))
    const recorded = entries.filter((e) => e.kind === 'Count' && e.productSkuId)
    const end = new Date()
    return Array.from({ length: Number(period) }, (_, i) => {
      const day = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()))
      day.setUTCDate(day.getUTCDate() - Number(period) + i + 1)
      const key = day.toISOString().slice(0, 10)
      const counts = recorded.filter((e) => e.createdUtc.startsWith(key))
      return {
        day: key.slice(5),
        received: counts.reduce((n, e) => n + Math.max(0, e.quantity), 0),
        issued: counts.reduce((n, e) => n + Math.max(0, -e.quantity), 0),
      }
    })
  }, [period, entries])
  const ceiling = entries
    ? 3 * Math.max(1, Math.ceil(Math.max(...values.map((v) => Math.max(v.received, v.issued))) / 3))
    : CEILING
  const received = getCoords(values, 'received', ceiling),
    issued = getCoords(values, 'issued', ceiling)
  const receivedPath = curvedPath(received),
    issuedPath = curvedPath(issued)
  const fillArea = (path: string, coords: { x: number; y: number }[]) =>
    `${path} L ${coords[coords.length - 1].x} ${HEIGHT} L ${coords[0].x} ${HEIGHT} Z`
  const current = hoverIndex === null ? null : values[hoverIndex]
  return (
    <section className="bm-trend-card" aria-label="Inventory Trend Analysis">
      <div className="bm-trend-head">
        <div>
          <h2>Inventory Trend Analysis</h2>
          <p>
            {entries ? 'Daily count increases vs decreases' : 'Daily received vs issued stock'}{' '}
            <span>·</span> {!entries && period === '10' ? 'Oct 13–22' : `Last ${period} days`}
          </p>
        </div>
        <div className="bm-trend-picker">
          <BranchHomeIcon name="calendar" size={23} />
          <label className="bm-sr-only" htmlFor="bm-chart-period">
            Date range
          </label>
          <select
            id="bm-chart-period"
            value={period}
            onChange={(e) => {
              setPeriod(e.target.value as '7' | '10' | '30')
              setHoverIndex(null)
            }}
          >
            <option value="7">Last 7 Days</option>
            <option value="10">Last 10 Days</option>
            <option value="30">Last 30 Days</option>
          </select>
        </div>
      </div>
      <div className="bm-trend-toprow">
        {!entries && (
          <div className="bm-flow-insight">
            <strong>
              <i /> POSITIVE NET STOCK FLOW
            </strong>
            <p>Received stock exceeded issued stock across {period} days</p>
          </div>
        )}
        <div className="bm-chart-legend">
          <span>
            <i className="bm-dot-received" /> {entries ? 'Increase' : 'Stock Received'}
          </span>
          <span>
            <i className="bm-dot-issued" /> {entries ? 'Decrease' : 'Stock Issued'}
          </span>
        </div>
      </div>
      <div className="bm-chart-layout">
        <div className="bm-y-axis">
          {[3, 2, 1].map((i) => (
            <span key={i}>{(i * ceiling) / 3}</span>
          ))}
        </div>
        <div className="bm-chart-wrap">
          <svg
            className="bm-chart-svg"
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            preserveAspectRatio="none"
            role="img"
            aria-label={`Stock count increases and decreases over ${period} days`}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#0d9488" stopOpacity=".23" />
                <stop offset="1" stopColor="#0d9488" stopOpacity=".09" />
              </linearGradient>
            </defs>
            {[ceiling / 3, (2 * ceiling) / 3, ceiling].map((n) => (
              <line
                key={n}
                x1="0"
                x2={WIDTH}
                y1={HEIGHT - (n / ceiling) * (HEIGHT - 5)}
                y2={HEIGHT - (n / ceiling) * (HEIGHT - 5)}
                stroke="var(--bm-border)"
                strokeWidth="1"
              />
            ))}
            <path d={fillArea(receivedPath, received)} fill={`url(#${gradientId})`} />
            <path
              d={receivedPath}
              fill="none"
              stroke="#0d9488"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            <path
              d={issuedPath}
              fill="none"
              stroke="#2865f5"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            {received.map((p, i) => (
              <circle
                key={`r${i}`}
                cx={p.x}
                cy={p.y}
                r="3.5"
                fill="var(--bm-surface)"
                stroke="#0d9488"
                strokeWidth="2.4"
              >
                <title>{`${values[i].day} ${entries ? 'Increase' : 'Stock Received'}: ${values[i].received}`}</title>
              </circle>
            ))}
            {issued.map((p, i) => (
              <circle
                key={`i${i}`}
                cx={p.x}
                cy={p.y}
                r="3.5"
                fill="var(--bm-surface)"
                stroke="#2865f5"
                strokeWidth="2.4"
              >
                <title>{`${values[i].day} ${entries ? 'Decrease' : 'Stock Issued'}: ${values[i].issued}`}</title>
              </circle>
            ))}
            {values.map((p, i) => (
              <rect
                key={p.day + i}
                x={Math.max(0, received[i].x - WIDTH / values.length / 2)}
                y="0"
                width={WIDTH / values.length}
                height={HEIGHT}
                fill="transparent"
                onMouseEnter={() => setHoverIndex(i)}
                onMouseLeave={() => setHoverIndex(null)}
              >
                <title>{`${p.day}: ${entries ? 'Increase' : 'Received'} ${p.received}, ${entries ? 'Decrease' : 'Issued'} ${p.issued}`}</title>
              </rect>
            ))}
          </svg>
          {current && (
            <div className="bm-chart-tooltip" role="status">
              <strong>{current.day}</strong>
              <span>
                {entries ? 'Increase' : 'Received'}: {current.received.toLocaleString()}
              </span>
              <span>
                {entries ? 'Decrease' : 'Issued'}: {current.issued.toLocaleString()}
              </span>
            </div>
          )}
          <div className={`bm-x-axis ${period === '30' ? 'bm-x-axis--dense' : ''}`}>
            {values.map((p, i) => (
              <span key={p.day + i}>{period === '30' && i % 3 !== 0 ? '' : p.day}</span>
            ))}
          </div>
        </div>
      </div>
      <footer>TREND ANALYSIS · STOCK MOVEMENT</footer>
    </section>
  )
}
