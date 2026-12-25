import type { AdminLocation } from './locationTypes.ts'

export const reportPeriods = ['7', '30', '90', 'custom'] as const
export type ReportPeriod = (typeof reportPeriods)[number]
export type ReportFilters = { period: ReportPeriod; start: string; end: string; locationId: string }
export type ReportRange = { start: string; end: string }
export type ReportRecord = {
  date: string
  locationId: string
  productCount: number
  lowStock: number
  pendingOrders: number
  stockIn: number
  stockOut: number
}
export type ReportTrend = {
  label: string
  start: string
  end: string
  stockIn: number
  stockOut: number
}
export type AdminReport = {
  filters: ReportFilters
  range: ReportRange
  asOf: string
  hasData: boolean
  records: ReportRecord[]
  locations: AdminLocation[]
  kpis: { products: number; lowStock: number; pendingOrders: number }
  lowStock: { id: string; name: string; items: number }[]
  trend: ReportTrend[]
  snapshotDate: string | null
}
export type ReportFormat = 'PDF' | 'CSV'
export type ReportPreview = {
  format: ReportFormat
  report: AdminReport
  generated: false
  message: string
}
export interface AdminReportService {
  readonly mode: 'demo' | 'real'
  getLocations(): Promise<AdminLocation[]>
  getReport(filters: ReportFilters): Promise<AdminReport>
  previewReport(filters: ReportFilters, format: ReportFormat): Promise<ReportPreview>
}
