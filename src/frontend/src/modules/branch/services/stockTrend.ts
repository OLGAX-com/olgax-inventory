import type { Entry } from '../real/branchApi.ts'

export type TrendDay = { day: string; received: number; issued: number }
type Point = { x: number; y: number }

export const chartSize = { width: 660, height: 220 }
const sidePadding = 8
const topPadding = 5

/** Adds up the stock counts of each day. A count entry stores the change, not the new total. */
export function dailyCounts(entries: Entry[], days: number, today = new Date()): TrendDay[] {
  const counts = entries.filter((entry) => entry.kind === 'Count' && entry.productSkuId)
  return Array.from({ length: days }, (_, index) => {
    // The API sends UTC times, so the chart also groups by UTC days.
    const date = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - days + index + 1),
    )
    const key = date.toISOString().slice(0, 10)
    const changes = counts
      .filter((entry) => entry.createdUtc.startsWith(key))
      .map((entry) => entry.quantity)
    return {
      day: key.slice(5),
      received: changes.reduce((sum, change) => sum + Math.max(0, change), 0),
      issued: changes.reduce((sum, change) => sum + Math.max(0, -change), 0),
    }
  })
}

/** The top value of the chart. It is a multiple of 3 because the chart has three grid lines. */
export function chartCeiling(values: TrendDay[]) {
  const largest = Math.max(1, ...values.map((value) => Math.max(value.received, value.issued)))
  return 3 * Math.ceil(largest / 3)
}

export const heightOf = (value: number, ceiling: number) =>
  chartSize.height - (value / ceiling) * (chartSize.height - topPadding)

export const chartPoints = (values: number[], ceiling: number): Point[] =>
  values.map((value, index) => ({
    x: sidePadding + (index / (values.length - 1 || 1)) * (chartSize.width - sidePadding * 2),
    y: heightOf(value, ceiling),
  }))

/** Draws a smooth SVG line through all points (Catmull-Rom curve written as Bézier curves). */
export function curvedPath(points: Point[]) {
  const text = (value: number) => value.toFixed(1)
  return points.reduce((path, point, index) => {
    if (index === 0) return `M ${text(point.x)} ${text(point.y)}`
    const previous = points[index - 1]
    const next = points[index + 1] ?? point
    const before = points[index - 2] ?? previous
    const start = {
      x: previous.x + (point.x - before.x) / 6,
      y: previous.y + (point.y - before.y) / 6,
    }
    const end = { x: point.x - (next.x - previous.x) / 6, y: point.y - (next.y - previous.y) / 6 }
    return `${path} C ${text(start.x)} ${text(start.y)}, ${text(end.x)} ${text(end.y)}, ${text(point.x)} ${text(point.y)}`
  }, '')
}
