import {
  AuthServiceError,
  type DemoSession,
  type RealSession,
  type Session,
} from '../../../services/auth.ts'
import { auditEventTypes } from '../types/auditTypes.ts'
import type {
  AdminAuditService,
  AuditEvent,
  DemoAuditService,
  RealAuditService,
} from '../types/auditTypes.ts'
import { auditData } from '../data/mocks/auditData.ts'

function toEvent(value: unknown): AuditEvent {
  if (!value || typeof value !== 'object') throw new Error('The audit record response was invalid.')
  const row = value as Record<string, unknown>
  const {
    id,
    title,
    code,
    category,
    outcome,
    actorDisplay,
    actorRoles,
    occurredAtUtc,
    targetType,
    targetId,
  } = row
  if (
    typeof id !== 'string' ||
    typeof title !== 'string' ||
    typeof code !== 'string' ||
    typeof category !== 'string' ||
    !auditEventTypes.some((type) => type === category) ||
    (outcome !== 'succeeded' && outcome !== 'rejected' && outcome !== 'denied') ||
    typeof actorDisplay !== 'string' ||
    typeof actorRoles !== 'string' ||
    typeof occurredAtUtc !== 'string' ||
    !Number.isFinite(Date.parse(occurredAtUtc))
  )
    throw new Error('The audit record response was invalid.')

  return {
    id,
    title,
    action: code,
    type: category as AuditEvent['type'],
    outcome,
    actor: actorDisplay,
    actorRole: actorRoles,
    timestamp: occurredAtUtc,
    entity: typeof targetType === 'string' ? targetType : '',
    recordId: typeof targetId === 'string' ? targetId : '',
    comparison: null,
  }
}

export function createAdminAuditService(session: DemoSession): DemoAuditService
export function createAdminAuditService(session: RealSession): RealAuditService
export function createAdminAuditService(session: Session): AdminAuditService
export function createAdminAuditService(session: Session): AdminAuditService {
  const authorize = () => {
    if (!session.user.roles.includes('Admin'))
      throw new AuthServiceError(
        'Admin access is required for Audit & Activity Logs.',
        'authorization',
      )
  }

  if (session.mode === 'demo')
    return {
      mode: 'demo',
      async getEvents() {
        authorize()
        return structuredClone(auditData)
      },
    }

  const getJson = async (path: string, signal: AbortSignal) => {
    authorize()
    const response = await fetch(`/api/admin/audit-events${path}`, {
      headers: { Authorization: `Bearer ${session.accessToken}` },
      cache: 'no-store',
      signal,
    })
    if (response.status === 401)
      throw new AuthServiceError('Your session has expired. Sign in again.', 'authentication')
    if (response.status === 403)
      throw new AuthServiceError('Current Admin access is required.', 'authorization')
    if (response.status === 429)
      throw new Error('Too many audit requests. Wait a moment and retry.')
    if (response.status === 404) throw new Error('This audit record is no longer available.')
    if (!response.ok) throw new Error('Audit records could not be loaded. Retry.')
    return response.json()
  }

  return {
    mode: 'real',
    async list(view, signal) {
      const query = new URLSearchParams({ period: view.filters.period, page: String(view.page) })
      if (view.filters.type) query.set('category', view.filters.type)
      if (view.filters.search.trim()) query.set('search', view.filters.search.trim())
      if (view.asOfUtc) query.set('asOfUtc', view.asOfUtc)
      const page = await getJson(`?${query}`, signal)
      if (
        !page ||
        !Array.isArray(page.items) ||
        !Number.isSafeInteger(page.total) ||
        page.total < 0 ||
        !Number.isSafeInteger(page.page) ||
        page.page < 1 ||
        !Number.isSafeInteger(page.pageSize) ||
        page.pageSize < 1 ||
        page.pageSize > 50 ||
        page.items.length > page.pageSize ||
        typeof page.asOfUtc !== 'string' ||
        !Number.isFinite(Date.parse(page.asOfUtc))
      )
        throw new Error('The audit list response was invalid.')
      return {
        items: page.items.map(toEvent),
        total: page.total,
        page: page.page,
        pageSize: page.pageSize,
        asOfUtc: page.asOfUtc,
      }
    },
    async get(id, signal) {
      const data = await getJson(`/${encodeURIComponent(id)}`, signal)
      const event = toEvent(data?.event)
      if (
        event.id !== id ||
        !Array.isArray(data.changedFields) ||
        !data.changedFields.every((field: unknown) =>
          [
            'fullName',
            'username',
            'email',
            'phoneNumber',
            'role',
            'location',
            'status',
            'permissions',
            'name',
            'code',
            'type',
            'parent',
            'address',
            'description',
            'category',
            'brand',
            'unit',
            'packaging',
            'variants',
            'sku',
            'measurementType',
          ].includes(String(field)),
        )
      )
        throw new Error('The audit details response was invalid.')
      return { event, changedFields: data.changedFields }
    },
  }
}
