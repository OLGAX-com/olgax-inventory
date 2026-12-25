import type { ReportRecord } from '../../types/reportTypes.ts'
import { shiftReportDate } from '../../utils/reports.ts'

// Fixed fictional reporting calendar. Separate from live data and editable catalog fixtures.
export const reportDemoDate = '2026-10-27'
const locations = [
  { id: 'demo-hq', products: 320, low: 4, orders: 1 },
  { id: 'demo-branch-01', products: 850, low: 11, orders: 3 },
  { id: 'demo-branch-02', products: 720, low: 8, orders: 2 },
  { id: 'demo-central', products: 1284, low: 15, orders: 6 },
]
// Last 30 days reproduce the four illustrated chart pairs exactly.
const movements = [58, 72, 65, 86].map((stockIn, index) => ({
  offset: 26 - index * 7,
  stockIn,
  stockOut: [42, 56, 48, 71][index],
}))
const earlier = Array.from({ length: 8 }, (_, index) => ({
  offset: 33 + index * 7,
  stockIn: 46 + index * 3,
  stockOut: 31 + index * 2,
}))
export const reportData: ReportRecord[] = Array.from({ length: 90 }, (_, index) => {
  const offset = 89 - index,
    movement = [...movements, ...earlier].find((item) => item.offset === offset)
  const share = (total: number, locationIndex: number) =>
    Math.floor((total * (locationIndex + 1)) / 4) - Math.floor((total * locationIndex) / 4)
  return locations.map((location, locationIndex) => ({
    date: shiftReportDate(reportDemoDate, -offset),
    locationId: location.id,
    productCount: Math.max(0, location.products - Math.floor(offset / 7)),
    lowStock: Math.max(0, location.low - Math.floor(offset / 14)),
    pendingOrders: Math.max(0, location.orders - Math.floor(offset / 21)),
    stockIn: movement ? share(movement.stockIn, locationIndex) : 0,
    stockOut: movement ? share(movement.stockOut, locationIndex) : 0,
  }))
}).flat()
