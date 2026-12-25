import { useId, useState } from 'react'
import { thirtyDayTrend } from '../data/demoBranch'
import type { Entry } from '../real/branchApi'
import {
  chartCeiling,
  chartPoints,
  chartSize,
  curvedPath,
  dailyCounts,
  heightOf,
} from '../services/stockTrend'
import { BranchHomeIcon } from './BranchHomeIcon'

const { width, height } = chartSize
const periods = [7, 10, 30]
const demoCeiling = 3000

/** With entries the chart shows live stock counts. Without them it shows the sample branch. */
export function InventoryTrendChart({ entries }: { entries?: Entry[] }) {
  const [period, setPeriod] = useState(10)
  const [hovered, setHovered] = useState<number | null>(null)
  const gradientId = useId().replace(/:/g, '')

  const values = entries ? dailyCounts(entries, period) : thirtyDayTrend.slice(-period)
  const ceiling = entries ? chartCeiling(values) : demoCeiling
  const gridValues = [ceiling / 3, (2 * ceiling) / 3, ceiling]
  const names = entries
    ? { received: 'Increase', issued: 'Decrease' }
    : { received: 'Received', issued: 'Issued' }
  const legend = entries ? names : { received: 'Stock Received', issued: 'Stock Issued' }
  const lines = [
    { key: 'received', colour: '#0d9488' },
    { key: 'issued', colour: '#2865f5' },
  ].map(({ key, colour }) => {
    const series = key as 'received' | 'issued'
    const points = chartPoints(
      values.map((value) => value[series]),
      ceiling,
    )
    return { series, colour, points, path: curvedPath(points) }
  })
  const received = lines[0]
  const area = `${received.path} L ${received.points.at(-1)?.x} ${height} L ${received.points[0].x} ${height} Z`
  const current = hovered === null ? null : values[hovered]
  const columnWidth = width / values.length

  return (
    <section className="bm-trend-card" aria-label="Inventory Trend Analysis">
      <div className="bm-trend-head">
        <div>
          <h2>Inventory Trend Analysis</h2>
          <p>
            {entries ? 'Daily count increases vs decreases' : 'Daily received vs issued stock'}{' '}
            <span>·</span> {!entries && period === 10 ? 'Oct 13–22' : `Last ${period} days`}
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
            onChange={(event) => {
              setPeriod(Number(event.target.value))
              setHovered(null)
            }}
          >
            {periods.map((days) => (
              <option value={days} key={days}>
                Last {days} Days
              </option>
            ))}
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
            <i className="bm-dot-received" /> {legend.received}
          </span>
          <span>
            <i className="bm-dot-issued" /> {legend.issued}
          </span>
        </div>
      </div>
      <div className="bm-chart-layout">
        <div className="bm-y-axis">
          {[...gridValues].reverse().map((value) => (
            <span key={value}>{value}</span>
          ))}
        </div>
        <div className="bm-chart-wrap">
          <svg
            className="bm-chart-svg"
            viewBox={`0 0 ${width} ${height}`}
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
            {gridValues.map((value) => (
              <line
                key={value}
                x1="0"
                x2={width}
                y1={heightOf(value, ceiling)}
                y2={heightOf(value, ceiling)}
                stroke="var(--bm-border)"
                strokeWidth="1"
              />
            ))}
            <path d={area} fill={`url(#${gradientId})`} />
            {lines.map(({ series, colour, path }) => (
              <path
                key={series}
                d={path}
                fill="none"
                stroke={colour}
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {lines.flatMap(({ series, colour, points }) =>
              points.map((point, index) => (
                <circle
                  key={series + index}
                  cx={point.x}
                  cy={point.y}
                  r="3.5"
                  fill="var(--bm-surface)"
                  stroke={colour}
                  strokeWidth="2.4"
                >
                  <title>{`${values[index].day} ${legend[series]}: ${values[index][series]}`}</title>
                </circle>
              )),
            )}
            {/* Invisible columns make the whole day react to the mouse, not only the small dots. */}
            {values.map((value, index) => (
              <rect
                key={value.day}
                x={Math.max(0, received.points[index].x - columnWidth / 2)}
                y="0"
                width={columnWidth}
                height={height}
                fill="transparent"
                onMouseEnter={() => setHovered(index)}
                onMouseLeave={() => setHovered(null)}
              >
                <title>{`${value.day}: ${names.received} ${value.received}, ${names.issued} ${value.issued}`}</title>
              </rect>
            ))}
          </svg>
          {current && (
            <div className="bm-chart-tooltip" role="status">
              <strong>{current.day}</strong>
              <span>
                {names.received}: {current.received.toLocaleString()}
              </span>
              <span>
                {names.issued}: {current.issued.toLocaleString()}
              </span>
            </div>
          )}
          {/* With 30 days there is only space for every third label. */}
          <div className={`bm-x-axis ${period === 30 ? 'bm-x-axis--dense' : ''}`}>
            {values.map((value, index) => (
              <span key={value.day}>{period === 30 && index % 3 !== 0 ? '' : value.day}</span>
            ))}
          </div>
        </div>
      </div>
      <footer>TREND ANALYSIS · STOCK MOVEMENT</footer>
    </section>
  )
}
