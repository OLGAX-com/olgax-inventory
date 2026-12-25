import type { AdminLocation } from '../types/locationTypes.ts'
import { reportPeriods } from '../types/reportTypes.ts'
import type { AdminReport, ReportFilters, ReportRange, ReportRecord } from '../types/reportTypes.ts'
import { hasErrors, throwIfInvalid, type FieldErrors } from './fieldErrors.ts'

const dayMs = 86_400_000
/** One leap year. A longer range makes the preview table too large. */
const maximumRangeDays = 366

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
  const errors: FieldErrors = {}
  if (!validReportDate(start)) errors.start = 'Enter a valid start date.'
  if (!validReportDate(end)) errors.end = 'Enter a valid end date.'
  if (!hasErrors(errors)) {
    if (start > end) errors.end = 'End date must be on or after the start date.'
    else if (reportDayCount({ start, end }) > maximumRangeDays)
      errors.end = `Choose a range of up to ${maximumRangeDays} days for this preview.`
  }
  return errors
}

export function validateReportFilters(filters: ReportFilters, locations: AdminLocation[]) {
  const errors: FieldErrors = {}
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

const sumOf = (
  records: ReportRecord[],
  field: 'stockIn' | 'stockOut' | 'lowStock' | 'pendingOrders',
) => records.reduce((total, record) => total + record[field], 0)

/** The newest record of each location. The KPIs use these records, not the whole period. */
function latestRecords(records: ReportRecord[], locations: AdminLocation[]) {
  return locations.flatMap((location) => {
    const newestFirst = records
      .filter((record) => record.locationId === location.id)
      .sort((a, b) => b.date.localeCompare(a.date))
    return newestFirst.slice(0, 1)
  })
}

/** Divides the period into at most four parts and adds up the movements of each part. */
function movementTrend(records: ReportRecord[], range: ReportRange, labelPrefix: string) {
  const days = reportDayCount(range)
  const parts = Math.min(4, days)
  const partStart = (index: number) =>
    shiftReportDate(range.start, Math.ceil((index * days) / parts))
  return Array.from({ length: parts }, (_, index) => {
    const start = partStart(index)
    const end = shiftReportDate(partStart(index + 1), -1)
    const rows = records.filter((record) => record.date >= start && record.date <= end)
    return {
      label: `${labelPrefix} ${index + 1}`,
      start,
      end,
      stockIn: sumOf(rows, 'stockIn'),
      stockOut: sumOf(rows, 'stockOut'),
    }
  })
}

export function buildAdminReport(
  source: ReportRecord[],
  filters: ReportFilters,
  locations: AdminLocation[],
  asOf: string,
): AdminReport {
  throwIfInvalid(validateReportFilters(filters, locations))
  const selected = eligibleReportLocations(locations).filter(
    (location) => !filters.locationId || location.id === filters.locationId,
  )
  const range = resolveReportRange(filters, asOf)
  const records = source.filter(
    (record) =>
      selected.some((location) => location.id === record.locationId) &&
      record.date >= range.start &&
      record.date <= range.end,
  )
  const latest = latestRecords(records, selected)
  const dates = latest.map((record) => record.date).sort()
  return structuredClone({
    filters,
    range,
    asOf,
    hasData: records.length > 0,
    records,
    locations: selected,
    kpis: {
      // The locations share the same products, so the largest count is the number of products.
      products: Math.max(0, ...latest.map((record) => record.productCount)),
      lowStock: sumOf(latest, 'lowStock'),
      pendingOrders: sumOf(latest, 'pendingOrders'),
    },
    lowStock: latest
      .map((record) => ({
        id: record.locationId,
        name: selected.find((location) => location.id === record.locationId)!.name,
        items: record.lowStock,
      }))
      .sort((a, b) => b.items - a.items),
    trend: movementTrend(records, range, filters.period === '30' ? 'Week' : 'Period'),
    snapshotDate: dates.at(-1) ?? null,
  })
}
