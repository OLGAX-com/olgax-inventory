export const auditEventTypes = ['accounts', 'catalog', 'inventory', 'purchasing', 'locations'] as const
export type AuditEventType = typeof auditEventTypes[number]
export const auditTypeLabels: Record<AuditEventType, string> = {
  accounts: 'User Accounts', catalog: 'Product Catalog', inventory: 'Warehouse', purchasing: 'Purchasing', locations: 'Administration',
}
export const auditPeriods = ['24h', '7', '30', '90', 'all'] as const
export type AuditPeriod = typeof auditPeriods[number]
export type AuditFilters = { search: string; type: AuditEventType | ''; period: AuditPeriod }
export type AuditViewState = { filters: AuditFilters; page: number; selectedId: string | null }
export type AuditEvent = {
  id: string; title: string; action: string; type: AuditEventType; actor: string; actorRole: string
  entity: string; recordId: string; timestamp: string
  comparison: { field: string; before: string; after: string } | null
}
export type AuditSnapshot = { asOf: string; events: AuditEvent[] }
export interface AdminAuditService {
  readonly mode: 'demo' | 'real'
  getEvents(): Promise<AuditSnapshot>
}
