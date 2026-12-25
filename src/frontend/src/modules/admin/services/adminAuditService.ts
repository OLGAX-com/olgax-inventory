import type { DemoSession, RealSession, Session } from '../../../services/auth.ts'
import { auditData } from '../data/mocks/auditData.ts'
import { auditEventTypes, auditFieldLabels } from '../types/auditTypes.ts'
import type {
  AdminAuditService,
  AuditEvent,
  DemoAuditService,
  RealAuditPage,
  RealAuditService,
} from '../types/auditTypes.ts'
import { createAdminApi, requireAdmin } from './adminApi.ts'

type Row = Record<string, unknown>
const auditPath = '/api/admin/audit-events'
const maximumPageSize = 50
const outcomes = ['succeeded', 'rejected', 'denied']

const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null
const isTime = (value: unknown): value is string =>
  typeof value === 'string' && Number.isFinite(Date.parse(value))
const isWholeNumber = (value: unknown, minimum: number): value is number =>
  Number.isSafeInteger(value) && (value as number) >= minimum
const textOrEmpty = (value: unknown) => (typeof value === 'string' ? value : '')

function toEvent(value: unknown): AuditEvent {
  const texts = ['id', 'title', 'code', 'category', 'actorDisplay', 'actorRoles']
  if (
    !isRow(value) ||
    !texts.every((field) => typeof value[field] === 'string') ||
    !(auditEventTypes as readonly unknown[]).includes(value.category) ||
    !outcomes.includes(value.outcome as string) ||
    !isTime(value.occurredAtUtc)
  )
    throw new Error('The audit record response was invalid.')
  return {
    id: value.id as string,
    title: value.title as string,
    action: value.code as string,
    type: value.category as AuditEvent['type'],
    outcome: value.outcome as AuditEvent['outcome'],
    actor: value.actorDisplay as string,
    actorRole: value.actorRoles as string,
    timestamp: value.occurredAtUtc,
    entity: textOrEmpty(value.targetType),
    recordId: textOrEmpty(value.targetId),
    comparison: null,
  }
}

function toPage(reply: unknown): RealAuditPage {
  if (
    !isRow(reply) ||
    !Array.isArray(reply.items) ||
    !isWholeNumber(reply.total, 0) ||
    !isWholeNumber(reply.page, 1) ||
    !isWholeNumber(reply.pageSize, 1) ||
    reply.pageSize > maximumPageSize ||
    reply.items.length > reply.pageSize ||
    !isTime(reply.asOfUtc)
  )
    throw new Error('The audit list response was invalid.')
  const { total, page, pageSize, asOfUtc } = reply
  return { items: reply.items.map(toEvent), total, page, pageSize, asOfUtc }
}

export function createAdminAuditService(
  session: DemoSession,
  onSessionRejected?: (session: Session) => void,
): DemoAuditService
export function createAdminAuditService(
  session: RealSession,
  onSessionRejected?: (session: Session) => void,
): RealAuditService
export function createAdminAuditService(
  session: Session,
  onSessionRejected?: (session: Session) => void,
): AdminAuditService
export function createAdminAuditService(
  session: Session,
  onSessionRejected?: (session: Session) => void,
): AdminAuditService {
  const guard = () => requireAdmin(session, 'Audit & Activity Logs')
  if (session.mode === 'demo')
    return {
      mode: 'demo',
      async getEvents() {
        guard()
        return structuredClone(auditData)
      },
    }

  const api = createAdminApi(session, {
    name: 'Audit & Activity Logs',
    failure: 'Audit records could not be loaded. Retry.',
    onSessionRejected,
  })
  return {
    mode: 'real',
    async list({ filters, page, asOfUtc }, signal) {
      guard()
      const query = new URLSearchParams({ period: filters.period, page: String(page) })
      if (filters.type) query.set('category', filters.type)
      if (filters.search.trim()) query.set('search', filters.search.trim())
      // The first page fixes the time. New events cannot move records to another page afterwards.
      if (asOfUtc) query.set('asOfUtc', asOfUtc)
      return toPage(await api<unknown>(`${auditPath}?${query}`, { signal }))
    },
    async get(id, signal) {
      guard()
      const reply = await api<Row | null>(`${auditPath}/${encodeURIComponent(id)}`, { signal })
      const event = toEvent(reply?.event)
      const changedFields = reply?.changedFields
      if (
        event.id !== id ||
        !Array.isArray(changedFields) ||
        !changedFields.every((field) => String(field) in auditFieldLabels)
      )
        throw new Error('The audit details response was invalid.')
      return { event, changedFields }
    },
  }
}
