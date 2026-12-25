import { auditEventTypes, auditPeriods } from '../types/auditTypes.ts'
import type { AuditEvent, AuditFilters } from '../types/auditTypes.ts'

export const emptyAuditFilters: AuditFilters = { search: '', type: '', period: '7' }
export const auditPageSize = 5
const duration: Record<string, number> = {
  '24h': 86_400_000,
  '7': 7 * 86_400_000,
  '30': 30 * 86_400_000,
  '90': 90 * 86_400_000,
}
export function filterAuditEvents(events: AuditEvent[], filters: AuditFilters, asOf: string) {
  if (
    !(auditPeriods as readonly string[]).includes(filters.period) ||
    (filters.type && !(auditEventTypes as readonly string[]).includes(filters.type))
  )
    throw new Error('Select a supported audit event type and time period.')
  const end = Date.parse(asOf)
  if (!Number.isFinite(end)) throw new Error('The audit dataset clock is unavailable.')
  const start = filters.period === 'all' ? -Infinity : end - duration[filters.period]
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
export function auditPage(events: AuditEvent[], requestedPage: number, selectedId: string | null) {
  const pages = Math.max(1, Math.ceil(events.length / auditPageSize))
  const page = Math.max(
    1,
    Math.min(pages, Number.isFinite(requestedPage) ? Math.trunc(requestedPage) : 1),
  )
  const rows = events.slice((page - 1) * auditPageSize, page * auditPageSize)
  return {
    page,
    pages,
    rows,
    total: events.length,
    selected: rows.find((event) => event.id === selectedId) ?? rows[0] ?? null,
    from: rows.length ? (page - 1) * auditPageSize + 1 : 0,
    to: (page - 1) * auditPageSize + rows.length,
  }
}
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
