import type { AdminLocation } from '../types/locationTypes.ts'
import { reportPeriods } from '../types/reportTypes.ts'
import type { AdminReport, ReportFilters, ReportRange, ReportRecord } from '../types/reportTypes.ts'

const dayMs = 86_400_000
export const emptyReportFilters: ReportFilters = {
  period: '30',
  start: '',
  end: '',
  locationId: '',
}
export const shiftReportDate = (date: string, days: number) =>
  new Date(Date.parse(date + 'T00:00:00Z') + days * dayMs).toISOString().slice(0, 10)
export const reportDayCount = (range: ReportRange) =>
  Math.round((Date.parse(range.end) - Date.parse(range.start)) / dayMs) + 1
export const eligibleReportLocations = (locations: AdminLocation[]) =>
  locations.filter((location) => location.status === 'Active' && location.type !== 'Storage')
export function validReportDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const parsed = new Date(date + 'T00:00:00Z')
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
}
export function validateReportRange(start: string, end: string) {
  const errors: Record<string, string> = {}
  if (!validReportDate(start)) errors.start = 'Enter a valid start date.'
  if (!validReportDate(end)) errors.end = 'Enter a valid end date.'
  if (!Object.keys(errors).length) {
    if (start > end) errors.end = 'End date must be on or after the start date.'
    else if (reportDayCount({ start, end }) > 366)
      errors.end = 'Choose a range of up to 366 days for this preview.'
  }
  return errors
}
export function validateReportFilters(filters: ReportFilters, locations: AdminLocation[]) {
  const errors: Record<string, string> = {}
  if (!(reportPeriods as readonly string[]).includes(filters.period))
    errors.period = 'Select a supported report period.'
  if (filters.period === 'custom')
    Object.assign(errors, validateReportRange(filters.start, filters.end))
  if (
    filters.locationId &&
    !eligibleReportLocations(locations).some((location) => location.id === filters.locationId)
  )
    errors.locationId =
      'This location is not available for reporting. Reset the filters to choose an active company location.'
  return errors
}
export function resolveReportRange(filters: ReportFilters, asOf: string): ReportRange {
  return filters.period === 'custom'
    ? { start: filters.start, end: filters.end }
    : { start: shiftReportDate(asOf, 1 - Number(filters.period)), end: asOf }
}
export const reportPeriodLabel = (filters: ReportFilters) =>
  filters.period === 'custom' ? 'Custom Date Range' : `Last ${filters.period} days`
export const reportLocationLabel = (filters: ReportFilters, locations: AdminLocation[]) =>
  filters.locationId
    ? (locations.find((location) => location.id === filters.locationId)?.name ??
      'Unavailable location')
    : `All ${locations.length} active locations`
export function buildAdminReport(
  source: ReportRecord[],
  filters: ReportFilters,
  locations: AdminLocation[],
  asOf: string,
): AdminReport {
  const errors = validateReportFilters(filters, locations)
  if (Object.keys(errors).length) throw new ReportValidationError(errors)
  const selected = eligibleReportLocations(locations).filter(
    (location) => !filters.locationId || location.id === filters.locationId,
  )
  const range = resolveReportRange(filters, asOf),
    days = reportDayCount(range)
  const records = source.filter(
    (record) =>
      selected.some((location) => location.id === record.locationId) &&
      record.date >= range.start &&
      record.date <= range.end,
  )
  const latest = selected.flatMap((location) => {
    const rows = records
      .filter((record) => record.locationId === location.id)
      .sort((a, b) => b.date.localeCompare(a.date))
    return rows.length ? [rows[0]] : []
  })
  const products = new Set<number>()
  // Demo counts describe overlapping sets report-product-1..N, not A07's editable fixtures.
  for (const record of latest)
    for (let number = 1; number <= record.productCount; number++) products.add(number)
  const buckets = Math.min(4, days)
  const trend = Array.from({ length: buckets }, (_, index) => {
    const start = shiftReportDate(range.start, Math.ceil((index * days) / buckets))
    const end = shiftReportDate(range.start, Math.ceil(((index + 1) * days) / buckets) - 1)
    const rows = records.filter((record) => record.date >= start && record.date <= end)
    return {
      label: filters.period === '30' ? `Week ${index + 1}` : `Period ${index + 1}`,
      start,
      end,
      stockIn: rows.reduce((sum, row) => sum + row.stockIn, 0),
      stockOut: rows.reduce((sum, row) => sum + row.stockOut, 0),
    }
  })
  return structuredClone({
    filters,
    range,
    asOf,
    hasData: records.length > 0,
    records,
    locations: selected,
    kpis: {
      products: products.size,
      lowStock: latest.reduce((sum, record) => sum + record.lowStock, 0),
      pendingOrders: latest.reduce((sum, record) => sum + record.pendingOrders, 0),
    },
    lowStock: latest
      .map((record) => ({
        id: record.locationId,
        name: selected.find((location) => location.id === record.locationId)!.name,
        items: record.lowStock,
      }))
      .sort((a, b) => b.items - a.items),
    trend,
    snapshotDate:
      latest
        .map((record) => record.date)
        .sort()
        .at(-1) ?? null,
  })
}
export class ReportValidationError extends Error {
  fields: Record<string, string>
  constructor(fields: Record<string, string>) {
    super(Object.values(fields).join(' '))
    this.fields = fields
  }
}
