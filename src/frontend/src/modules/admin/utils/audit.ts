import { auditEventTypes, auditPeriods } from '../types/auditTypes.ts'
import type { AuditEvent, AuditFilters, RealAuditPage } from '../types/auditTypes.ts'

export const emptyAuditFilters: AuditFilters = { search: '', type: '', period: '7' }
export const auditPageSize = 5

const dayMs = 86_400_000
const periodMs = {
  '24h': dayMs,
  '7': 7 * dayMs,
  '30': 30 * dayMs,
  '90': 90 * dayMs,
  all: Infinity,
}

export function filterAuditEvents(events: AuditEvent[], filters: AuditFilters, asOf: string) {
  if (
    !(auditPeriods as readonly string[]).includes(filters.period) ||
    (filters.type && !(auditEventTypes as readonly string[]).includes(filters.type))
  )
    throw new Error('Select a supported audit event type and time period.')
  const end = Date.parse(asOf)
  if (!Number.isFinite(end)) throw new Error('The audit dataset clock is unavailable.')
  const start = end - periodMs[filters.period]
  const search = filters.search.trim().replace(/\s+/g, ' ').toLocaleLowerCase()
  return events
    .filter((event) => {
      const timestamp = Date.parse(event.timestamp)
      const text = [
        event.actor,
        event.actorRole,
        event.recordId,
        event.id,
        event.action,
        event.title,
        event.entity,
        event.type,
      ]
        .join(' ')
        .replace(/\s+/g, ' ')
        .toLocaleLowerCase()
      return (
        Number.isFinite(timestamp) &&
        timestamp > start &&
        timestamp <= end &&
        (!filters.type || event.type === filters.type) &&
        (!search || text.includes(search))
      )
    })
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp) || a.id.localeCompare(b.id))
}

export type AuditPageView = {
  rows: AuditEvent[]
  page: number
  pages: number
  total: number
  /** The position of the first and the last row, for "Showing 6–10 of 12". */
  from: number
  to: number
  selected: AuditEvent | null
}

function pageView(
  rows: AuditEvent[],
  { page, pageSize, total }: { page: number; pageSize: number; total: number },
  selectedId: string | null,
): AuditPageView {
  const before = rows.length ? (page - 1) * pageSize : 0
  return {
    rows,
    page,
    pages: Math.max(1, Math.ceil(total / pageSize)),
    total,
    from: rows.length ? before + 1 : 0,
    to: before + rows.length,
    selected: rows.find((event) => event.id === selectedId) ?? rows[0] ?? null,
  }
}

/** One page of events that are already in the browser. */
export function auditPage(events: AuditEvent[], requestedPage: number, selectedId: string | null) {
  const pages = Math.max(1, Math.ceil(events.length / auditPageSize))
  const wanted = Number.isFinite(requestedPage) ? Math.trunc(requestedPage) : 1
  const page = Math.max(1, Math.min(pages, wanted))
  const rows = events.slice((page - 1) * auditPageSize, page * auditPageSize)
  return pageView(rows, { page, pageSize: auditPageSize, total: events.length }, selectedId)
}

/** One page of events that the API has cut already. */
export const realAuditPage = (reply: RealAuditPage, selectedId: string | null) =>
  pageView(reply.items, reply, selectedId)

export function filteredAuditSelection(events: AuditEvent[], selectedId: string | null) {
  const index = events.findIndex((event) => event.id === selectedId)
  return {
    page: index < 0 ? 1 : Math.floor(index / auditPageSize) + 1,
    selectedId: index < 0 ? (events[0]?.id ?? null) : selectedId,
  }
}

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Colombo',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const timeFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Colombo',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
})
export const auditTimestamp = (timestamp: string) =>
  `${dateFormat.format(new Date(timestamp))} · ${timeFormat.format(new Date(timestamp))}`
