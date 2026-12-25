import type {
  AdminDashboardApiListMetric,
  AdminDashboardApiMetric,
  AdminDashboardApiResponse,
  AdminDashboardData,
  AdminDashboardListMetric,
  AdminDashboardMetric,
} from '../types/types.ts'
import { utcDateTime } from '../utils/dates.ts'

type Row = Record<string, unknown>
const maximumActivityItems = 5

const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null
const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
const isPercentage = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100
const isUtcTime = (value: unknown): value is string =>
  typeof value === 'string' && value.endsWith('Z') && Number.isFinite(Date.parse(value))
const hasTexts = (row: Row, fields: string[]) =>
  fields.every((field) => typeof row[field] === 'string')

/** An unavailable metric has no value, but it must have a note that explains why. */
function hasMetricShape(value: unknown, isValue: (metric: unknown) => boolean): value is Row {
  if (!isRow(value) || typeof value.available !== 'boolean') return false
  if (typeof value.note !== 'string' && (value.note !== null || !value.available)) return false
  return value.available ? isValue(value.value) : value.value === null
}

const isMetric = (value: unknown): value is AdminDashboardApiMetric =>
  hasMetricShape(value, isCount)

const isListMetric = <T>(
  value: unknown,
  isItem: (item: unknown) => item is T,
): value is AdminDashboardApiListMetric<T> =>
  hasMetricShape(value, (list) => Array.isArray(list) && list.every(isItem)) &&
  (value.scale === undefined || value.scale === null || isCount(value.scale))

type LowStock = { location: string; items: number }
const isLowStock = (value: unknown): value is LowStock =>
  isRow(value) && hasTexts(value, ['location']) && isCount(value.items)

type Seller = { name: string; sku: string; percentage: number }
const isSeller = (value: unknown): value is Seller =>
  isRow(value) && hasTexts(value, ['name', 'sku']) && isPercentage(value.percentage)

const isActivity = (value: unknown) =>
  isRow(value) &&
  hasTexts(value, ['id', 'title', 'category', 'outcome']) &&
  isUtcTime(value.occurredAtUtc)

const countMetrics = [
  'totalProducts',
  'activeUsers',
  'activeBranches',
  'activeWarehouses',
  'pendingPurchaseOrders',
  'lowStockItems',
  'todayMovements',
  'stockFlowChangePercent',
]

/** The page shows totals to managers, so a broken answer is refused and never shown in part. */
export function isDashboardResponse(value: unknown): value is AdminDashboardApiResponse {
  return (
    isRow(value) &&
    isUtcTime(value.generatedAtUtc) &&
    countMetrics.every((name) => isMetric(value[name])) &&
    isListMetric(value.lowStockByLocation, isLowStock) &&
    isListMetric(value.movementSamples, isCount) &&
    isListMetric(value.topSellers, isSeller) &&
    Array.isArray(value.recentActivity) &&
    value.recentActivity.length <= maximumActivityItems &&
    value.recentActivity.every(isActivity) &&
    (value.recentActivityCoverage === 'complete' || value.recentActivityCoverage === 'partial') &&
    typeof value.recentActivityNote === 'string'
  )
}

const toMetric = (metric: AdminDashboardApiMetric): AdminDashboardMetric => ({
  ...metric,
  note: metric.note ?? '',
})
const toListMetric = <T, U>(
  metric: AdminDashboardApiListMetric<T>,
  toItem: (item: T, index: number) => U,
): AdminDashboardListMetric<U> => ({
  available: metric.available,
  value: metric.value?.map(toItem) ?? null,
  note: metric.note ?? '',
  scale: metric.scale,
})

export function toDashboardData(reply: AdminDashboardApiResponse): AdminDashboardData {
  return {
    totalProducts: toMetric(reply.totalProducts),
    activeUsers: toMetric(reply.activeUsers),
    activeBranches: toMetric(reply.activeBranches),
    activeWarehouses: toMetric(reply.activeWarehouses),
    pendingOrders: toMetric(reply.pendingPurchaseOrders),
    lowStockItems: toMetric(reply.lowStockItems),
    lowStock: toListMetric(reply.lowStockByLocation, (item, index) => ({
      ...item,
      id: `location-${index}`,
    })),
    todayMovements: toMetric(reply.todayMovements),
    stockFlowChangePercent: toMetric(reply.stockFlowChangePercent),
    movementSamples: toListMetric(reply.movementSamples, (item) => item),
    topSellers: toListMetric(reply.topSellers, (item, index) => ({
      ...item,
      id: `${index}-${item.sku}`,
    })),
    activity: reply.recentActivity.map((item) => ({
      ...item,
      displayWhen: utcDateTime(item.occurredAtUtc),
    })),
    activityCoverage: reply.recentActivityCoverage,
    activityNote: reply.recentActivityNote,
  }
}
