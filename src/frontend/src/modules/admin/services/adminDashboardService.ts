import type { AppMode } from '../../../app/config.ts'
import { AuthServiceError, type Session } from '../../../services/auth.ts'
import { adminDashboardData } from '../data/mocks/dashboardData.ts'
import type {
  AdminDashboardApiListMetric,
  AdminDashboardApiMetric,
  AdminDashboardApiResponse,
  AdminDashboardListMetric,
  AdminDashboardMetric,
  AdminDashboardService,
} from '../types/types.ts'

const nonNegativeInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
const validUtc = (value: unknown): value is string =>
  typeof value === 'string' && value.endsWith('Z') && Number.isFinite(Date.parse(value))

function metric(value: unknown): value is AdminDashboardApiMetric {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return (
    typeof item.available === 'boolean' &&
    (item.available ? nonNegativeInteger(item.value) : item.value === null) &&
    (item.note === null || typeof item.note === 'string') &&
    (item.available || typeof item.note === 'string')
  )
}

function listMetric<T>(
  value: unknown,
  validateItem: (item: unknown) => item is T,
): value is AdminDashboardApiListMetric<T> {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return (
    typeof item.available === 'boolean' &&
    (item.available
      ? Array.isArray(item.value) && item.value.every(validateItem)
      : item.value === null) &&
    (item.note === null || typeof item.note === 'string') &&
    (item.available || typeof item.note === 'string') &&
    (item.scale === undefined || item.scale === null || nonNegativeInteger(item.scale))
  )
}

function isApiResponse(value: unknown): value is AdminDashboardApiResponse {
  if (!value || typeof value !== 'object') return false
  const data = value as Record<string, unknown>
  const validSeller = (
    item: unknown,
  ): item is { name: string; sku: string; percentage: number } => {
    if (!item || typeof item !== 'object') return false
    const seller = item as Record<string, unknown>
    return (
      typeof seller.name === 'string' &&
      typeof seller.sku === 'string' &&
      typeof seller.percentage === 'number' &&
      Number.isFinite(seller.percentage) &&
      seller.percentage >= 0 &&
      seller.percentage <= 100
    )
  }
  const validLowStock = (item: unknown): item is { location: string; items: number } => {
    if (!item || typeof item !== 'object') return false
    const row = item as Record<string, unknown>
    return typeof row.location === 'string' && nonNegativeInteger(row.items)
  }
  return (
    validUtc(data.generatedAtUtc) &&
    metric(data.totalProducts) &&
    metric(data.activeUsers) &&
    metric(data.activeBranches) &&
    metric(data.activeWarehouses) &&
    metric(data.pendingPurchaseOrders) &&
    metric(data.lowStockItems) &&
    listMetric(data.lowStockByLocation, validLowStock) &&
    metric(data.todayMovements) &&
    metric(data.stockFlowChangePercent) &&
    listMetric(data.movementSamples, nonNegativeInteger) &&
    listMetric(data.topSellers, validSeller) &&
    Array.isArray(data.recentActivity) &&
    data.recentActivity.length <= 5 &&
    data.recentActivity.every(
      (event) =>
        !!event &&
        typeof event === 'object' &&
        typeof event.id === 'string' &&
        typeof event.title === 'string' &&
        typeof event.category === 'string' &&
        typeof event.outcome === 'string' &&
        validUtc(event.occurredAtUtc),
    ) &&
    (data.recentActivityCoverage === 'complete' || data.recentActivityCoverage === 'partial') &&
    typeof data.recentActivityNote === 'string'
  )
}

function toMetric(value: AdminDashboardApiMetric): AdminDashboardMetric {
  return { available: value.available, value: value.value, note: value.note ?? '' }
}

function toListMetric<T, U>(
  value: AdminDashboardApiListMetric<T>,
  map: (item: T, index: number) => U,
): AdminDashboardListMetric<U> {
  return {
    available: value.available,
    value: value.available ? value.value!.map(map) : null,
    note: value.note ?? '',
    scale: value.scale,
  }
}

function formatUtcTimestamp(value: string): string {
  return new Intl.DateTimeFormat('en', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
    timeZoneName: 'short',
  }).format(new Date(value))
}

export function createAdminDashboardService(mode: AppMode): AdminDashboardService
export function createAdminDashboardService(
  session: Session,
  onSessionRejected?: (session: Session) => void,
): AdminDashboardService
export function createAdminDashboardService(
  modeOrSession: AppMode | Session,
  onSessionRejected?: (session: Session) => void,
): AdminDashboardService {
  const session = typeof modeOrSession === 'string' ? null : modeOrSession
  const mode = typeof modeOrSession === 'string' ? modeOrSession : modeOrSession.mode
  if (mode === 'demo')
    return {
      async getDashboard() {
        return structuredClone(adminDashboardData)
      },
    }

  const realSession = session?.mode === 'real' ? session : null
  return {
    async getDashboard(signal) {
      if (!realSession?.accessToken)
        throw new AuthServiceError(
          'Real Admin dashboard requires an authenticated session.',
          'authentication',
        )
      const response = await fetch('/api/admin/dashboard', {
        headers: { Authorization: `Bearer ${realSession.accessToken}` },
        cache: 'no-store',
        signal,
      })
      if (response.status === 401) {
        onSessionRejected?.(realSession)
        throw new AuthServiceError('Your session has expired. Sign in again.', 'authentication')
      }
      if (response.status === 403)
        throw new AuthServiceError('Current Admin access is required.', 'authorization')
      if (!response.ok)
        throw new Error(
          'The live Admin Dashboard could not be loaded. Retry. No demo data is shown.',
        )
      const body: unknown = await response.json().catch(() => null)
      if (!isApiResponse(body))
        throw new Error('The live Admin Dashboard response was invalid. No demo data is shown.')
      return {
        totalProducts: toMetric(body.totalProducts),
        activeUsers: toMetric(body.activeUsers),
        activeBranches: toMetric(body.activeBranches),
        activeWarehouses: toMetric(body.activeWarehouses),
        pendingOrders: toMetric(body.pendingPurchaseOrders),
        lowStockItems: toMetric(body.lowStockItems),
        lowStock: toListMetric(body.lowStockByLocation, (item, index) => ({
          id: `location-${index}`,
          location: item.location,
          items: item.items,
        })),
        todayMovements: toMetric(body.todayMovements),
        stockFlowChangePercent: toMetric(body.stockFlowChangePercent),
        movementSamples: toListMetric(body.movementSamples, (item) => item),
        topSellers: toListMetric(body.topSellers, (item, index) => ({
          id: `${index}-${item.sku}`,
          name: item.name,
          sku: item.sku,
          percentage: item.percentage,
        })),
        activity: body.recentActivity.map((item) => ({
          ...item,
          occurredAtUtc: item.occurredAtUtc,
          displayWhen: formatUtcTimestamp(item.occurredAtUtc),
        })),
        activityCoverage: body.recentActivityCoverage,
        activityNote: body.recentActivityNote,
      }
    },
  }
}
