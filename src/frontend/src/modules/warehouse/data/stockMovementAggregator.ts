import type {
  GoodsReceiptApi,
  InboundPurchaseOrderApi,
  RegularPurchaseScheduleApi,
  ReplenishmentRequestApi,
} from '../../../services/api/warehouseService'
import type { BranchRequest } from './warehouseDemo'

export type MovementPeriodKey = '7d' | '10d' | '14d' | '30d' | '6m' | '1y' | 'custom'

export type MovementBarPoint = {
  key: string
  day: string
  received: number
  issued: number
}

export type AggregatedStockMovementResult = {
  bars: MovementBarPoint[]
  totalReceived: number
  totalIssued: number
  rangeLabel: string
}

const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
}

const MONTH_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

function addDays(d: Date, delta: number): Date {
  const next = startOfDay(d)
  next.setDate(next.getDate() + delta)
  return next
}

/** Formats a local Date instance as an ISO yyyy-mm-dd calendar date string. */
export function formatIsoDay(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function formatDayLabel(d: Date): string {
  return `${String(d.getDate()).padStart(2, '0')} ${MONTH_SHORT[d.getMonth()]}`
}

function formatMonthLabel(year: number, monthIndex: number): string {
  return `${MONTH_SHORT[monthIndex]} ${String(year).slice(-2)}`
}

export function parseUnitsFromText(raw?: string | number | null): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.max(0, Math.round(raw))
  const str = String(raw ?? '').trim()
  if (!str) return 0
  const matches = str.match(/\d+(?:\.\d+)?/g)
  if (!matches) return 0
  return Math.round(matches.reduce((sum, token) => sum + Number(token), 0))
}

export function parseWarehouseRecordDate(
  rawDate?: string | null,
  referenceDate: Date = new Date()
): Date | null {
  const today = startOfDay(referenceDate)
  const raw = String(rawDate ?? '').trim()
  if (!raw) return null

  const lower = raw.toLowerCase()
  if (lower.startsWith('today')) return today
  if (lower.startsWith('yesterday')) return addDays(today, -1)

  const isoPrefix = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw)
  if (isoPrefix) {
    const dt = new Date(Number(isoPrefix[1]), Number(isoPrefix[2]) - 1, Number(isoPrefix[3]))
    if (!Number.isNaN(dt.getTime())) return startOfDay(dt)
  }

  // Matches "19 Oct 2026" or "08 Dec · 15:48" or "20 Nov · 11:45 AM"
  const dayMonthYear = /(\d{1,2})\s+([A-Za-z]{3})(?:\s+(\d{4}))?/i.exec(raw)
  if (dayMonthYear) {
    const dayNum = Number(dayMonthYear[1])
    const monthIdx = MONTH_INDEX[dayMonthYear[2].toLowerCase()]
    if (monthIdx !== undefined && dayNum >= 1 && dayNum <= 31) {
      let year = dayMonthYear[3] ? Number(dayMonthYear[3]) : today.getFullYear()
      let candidate = new Date(year, monthIdx, dayNum)
      if (!dayMonthYear[3] && candidate.getTime() - today.getTime() > 30 * 86_400_000) {
        year -= 1
        candidate = new Date(year, monthIdx, dayNum)
      }
      if (!Number.isNaN(candidate.getTime())) return startOfDay(candidate)
    }
  }

  const parsed = new Date(raw)
  if (!Number.isNaN(parsed.getTime())) return startOfDay(parsed)

  return null
}

type BucketSpec = {
  key: string
  day: string
  start: Date
  end: Date
}

function buildBuckets(
  period: MovementPeriodKey,
  customStartDate: string | undefined,
  customEndDate: string | undefined,
  referenceDate: Date
): { buckets: BucketSpec[]; rangeLabel: string } {
  const today = startOfDay(referenceDate)

  if (period === '7d' || period === '10d' || period === '14d' || period === '30d') {
    const days = period === '7d' ? 7 : period === '10d' ? 10 : period === '14d' ? 14 : 30
    const buckets: BucketSpec[] = []
    for (let i = days - 1; i >= 0; i--) {
      const d = addDays(today, -i)
      buckets.push({
        key: formatIsoDay(d),
        day: formatDayLabel(d),
        start: d,
        end: d,
      })
    }
    return {
      buckets,
      rangeLabel: `Last ${days} Days`,
    }
  }

  if (period === '6m' || period === '1y') {
    const monthCount = period === '6m' ? 6 : 12
    const buckets: BucketSpec[] = []
    for (let i = monthCount - 1; i >= 0; i--) {
      const start = new Date(today.getFullYear(), today.getMonth() - i, 1)
      const end = new Date(start.getFullYear(), start.getMonth() + 1, 0)
      buckets.push({
        key: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}`,
        day: formatMonthLabel(start.getFullYear(), start.getMonth()),
        start,
        end,
      })
    }
    return {
      buckets,
      rangeLabel: period === '6m' ? 'Last 6 Months' : 'Last Year',
    }
  }

  // Custom date range
  const parsedStart = parseWarehouseRecordDate(customStartDate, today) ?? addDays(today, -13)
  const parsedEnd = parseWarehouseRecordDate(customEndDate, today) ?? today
  const start = parsedStart <= parsedEnd ? parsedStart : parsedEnd
  const end = parsedStart <= parsedEnd ? parsedEnd : parsedStart
  const spanDays = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1

  const buckets: BucketSpec[] = []
  if (spanDays <= 35) {
    for (let d = new Date(start); d <= end; d = addDays(d, 1)) {
      buckets.push({
        key: formatIsoDay(d),
        day: formatDayLabel(d),
        start: startOfDay(d),
        end: startOfDay(d),
      })
    }
  } else if (spanDays <= 140) {
    let cursor = startOfDay(start)
    let wk = 1
    while (cursor <= end) {
      const weekEnd = addDays(cursor, 6)
      const clampedEnd = weekEnd <= end ? weekEnd : end
      buckets.push({
        key: `w-${wk}-${formatIsoDay(cursor)}`,
        day: formatDayLabel(cursor),
        start: cursor,
        end: clampedEnd,
      })
      cursor = addDays(clampedEnd, 1)
      wk++
    }
  } else {
    let cursor = new Date(start.getFullYear(), start.getMonth(), 1)
    while (cursor <= end) {
      const monthEnd = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0)
      buckets.push({
        key: `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`,
        day: formatMonthLabel(cursor.getFullYear(), cursor.getMonth()),
        start: cursor < start ? start : cursor,
        end: monthEnd > end ? end : monthEnd,
      })
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1)
    }
  }

  return {
    buckets,
    rangeLabel: `${formatDayLabel(start)} – ${formatDayLabel(end)}`,
  }
}

export const DEMO_FALLBACK_RECEIVED_ROWS: GoodsReceiptApi[] = [
  {
    ref: 'RCV-2042',
    linked: 'RPL-2042',
    supplier: 'Lanka Dairy Co.',
    items: 'Araliya Rice 5kg, Kotmale Milk 1L',
    qty: '150 units',
    date: '19 Oct 2026',
    receivedBy: 'Warehouse Staff',
    status: 'Received',
  },
  {
    ref: 'RCV-2041',
    linked: 'RPL-2041',
    supplier: 'Watawala Estates',
    items: 'Brown Sugar 1kg, Watawala Tea 200g',
    qty: '120 units · 160 units',
    date: '19 Oct 2026',
    receivedBy: 'Warehouse Staff',
    status: 'Partially Received',
  },
  {
    ref: 'RCV-2040',
    linked: 'RPL-2040',
    supplier: 'Prima Ceylon',
    items: 'Flour 1kg, Eggs 10pk',
    qty: '180 units',
    date: '18 Oct 2026',
    receivedBy: 'Warehouse Staff',
    status: 'Received',
  },
]

/** Aggregates Received vs. Issued daily unit series over the selected time window from real warehouse requests and PO receipts. */
export function aggregateRequestBasedStockMovement(params: {
  period: MovementPeriodKey
  customStartDate?: string
  customEndDate?: string
  requests: BranchRequest[]
  goodsReceipts: GoodsReceiptApi[]
  inboundPurchaseOrders: InboundPurchaseOrderApi[]
  regularPurchases: RegularPurchaseScheduleApi[]
  replenishments: ReplenishmentRequestApi[]
  scopedSkus?: Set<string> | null
  scopedProductNames?: Set<string> | null
  isRealMode?: boolean
  referenceDate?: Date
}): AggregatedStockMovementResult {
  const refDate = params.referenceDate ?? new Date()
  const { buckets, rangeLabel } = buildBuckets(
    params.period,
    params.customStartDate,
    params.customEndDate,
    refDate
  )
  const points: MovementBarPoint[] = buckets.map((b) => ({
    key: b.key,
    day: b.day,
    received: 0,
    issued: 0,
  }))

  const addToBucket = (date: Date | null, field: 'received' | 'issued', qty: number) => {
    if (!date || qty <= 0) return
    const targetMs = startOfDay(date).getTime()
    const idx = buckets.findIndex(
      (b) => targetMs >= b.start.getTime() && targetMs <= b.end.getTime()
    )
    if (idx >= 0) {
      points[idx][field] += qty
    }
  }

  const matchesTextScope = (text: string) => {
    if (!params.scopedProductNames || params.scopedProductNames.size === 0) return true
    const lower = text.toLowerCase()
    for (const name of params.scopedProductNames) {
      if (lower.includes(name)) return true
    }
    return false
  }

  // 1. Stock Issued <- Request Page: Branch Incoming Requests (excluding Rejected)
  for (const req of params.requests) {
    if (req.status === 'Rejected') continue
    const dt = parseWarehouseRecordDate(req.requestedDate, refDate)
    const qty = params.scopedSkus
      ? req.items
          .filter((item) => params.scopedSkus!.has(item.sku))
          .reduce((sum, item) => sum + item.qty, 0)
      : req.totalUnits > 0
      ? req.totalUnits
      : req.items.reduce((sum, item) => sum + item.qty, 0)
    addToBucket(dt, 'issued', qty)
  }

  // 2. Stock Received <- Request Page: Received Inventory & Inbound Purchase Orders
  //    (plus arrived Regular Purchasing schedules & received Replenishments not yet logged as GRNs)
  const effectiveReceipts =
    !params.isRealMode && params.goodsReceipts.length === 0
      ? DEMO_FALLBACK_RECEIVED_ROWS
      : params.goodsReceipts

  const seenRefs = new Set<string>()
  const seenItemDateKeys = new Set<string>()

  for (const gr of effectiveReceipts) {
    if (gr.ref) seenRefs.add(gr.ref.toUpperCase())
    if (gr.linked) seenRefs.add(gr.linked.toUpperCase())
    if (params.scopedSkus && !matchesTextScope(gr.items)) continue
    const dt = parseWarehouseRecordDate(gr.date, refDate)
    const qty = parseUnitsFromText(gr.qty)
    if (dt) {
      seenItemDateKeys.add(`${formatIsoDay(dt)}|${gr.items.toLowerCase()}`)
    }
    addToBucket(dt, 'received', qty)
  }

  for (const po of params.inboundPurchaseOrders) {
    if (seenRefs.has(po.reference.toUpperCase())) continue
    const poQty = po.lines.reduce((sum, line) => {
      if (params.scopedSkus && !params.scopedSkus.has(line.productCode)) return sum
      const qty =
        line.receivedQty > 0
          ? line.receivedQty
          : po.status === 'Received'
          ? line.orderedQty
          : 0
      return sum + qty
    }, 0)
    if (poQty <= 0) continue
    const dt = parseWarehouseRecordDate(po.expectedDeliveryDate || '', refDate) ?? startOfDay(refDate)
    seenRefs.add(po.reference.toUpperCase())
    addToBucket(dt, 'received', poQty)
  }

  for (const reg of params.regularPurchases) {
    if (reg.lastDeliveryStatus !== 'Arrived' || !reg.lastDeliveryDate) continue
    if (seenRefs.has(reg.id.toUpperCase())) continue
    if (params.scopedSkus && !params.scopedSkus.has(reg.itemSku)) continue
    const dt = parseWarehouseRecordDate(reg.lastDeliveryDate, refDate)
    if (!dt) continue
    const dateKeyPrefix = `${formatIsoDay(dt)}|`
    const dupKey = `${dateKeyPrefix}${reg.itemName.toLowerCase()}`
    if (seenItemDateKeys.has(dupKey)) continue
    const alreadyCovered = Array.from(seenItemDateKeys).some(
      (key) => key.startsWith(dateKeyPrefix) && key.includes(reg.itemName.toLowerCase())
    )
    if (alreadyCovered) continue
    addToBucket(dt, 'received', Math.max(0, Math.round(reg.quantity)))
  }

  for (const rep of params.replenishments) {
    if (rep.status !== 'Received') continue
    if (seenRefs.has(rep.id.toUpperCase())) continue
    if (params.scopedSkus && !matchesTextScope(rep.items)) continue
    const dt = parseWarehouseRecordDate(rep.date, refDate)
    const qty = parseUnitsFromText(rep.qty)
    addToBucket(dt, 'received', qty)
  }

  const totalReceived = points.reduce((sum, p) => sum + p.received, 0)
  const totalIssued = points.reduce((sum, p) => sum + p.issued, 0)

  return {
    bars: points,
    totalReceived,
    totalIssued,
    rangeLabel,
  }
}
