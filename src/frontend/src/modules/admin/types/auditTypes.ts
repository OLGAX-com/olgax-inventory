export const auditEventTypes = [
  'accounts',
  'access',
  'catalog',
  'inventory',
  'purchasing',
  'locations',
] as const
export type AuditEventType = (typeof auditEventTypes)[number]
export const auditTypeLabels: Record<AuditEventType, string> = {
  accounts: 'User Accounts',
  access: 'Roles & Permissions',
  catalog: 'Product Catalog',
  inventory: 'Warehouse',
  purchasing: 'Purchasing',
  locations: 'Administration',
}
/** The names of the fields that the API can report as changed. The API never sends their values. */
export const auditFieldLabels: Record<string, string> = {
  fullName: 'Full name',
  username: 'Username',
  email: 'Email',
  phoneNumber: 'Phone number',
  role: 'Role',
  location: 'Location',
  status: 'Status',
  permissions: 'Permissions',
  name: 'Name',
  code: 'Code',
  type: 'Type',
  parent: 'Parent location',
  address: 'Address',
  description: 'Description',
  category: 'Category',
  brand: 'Brand',
  unit: 'Unit',
  packaging: 'Packaging',
  variants: 'Variants',
  sku: 'SKU',
  measurementType: 'Measurement type',
}
export const auditPeriods = ['24h', '7', '30', '90', 'all'] as const
export const auditPeriodLabels: Record<(typeof auditPeriods)[number], string> = {
  '24h': 'Last 24 Hours',
  '7': 'Last 7 Days',
  '30': 'Last 30 Days',
  '90': 'Last 90 Days',
  all: 'All Time',
}
export type AuditPeriod = (typeof auditPeriods)[number]
export type AuditFilters = { search: string; type: AuditEventType | ''; period: AuditPeriod }
export type AuditViewState = {
  filters: AuditFilters
  page: number
  selectedId: string | null
  asOfUtc?: string
}
export type AuditEvent = {
  id: string
  title: string
  action: string
  type: AuditEventType
  actor: string
  actorRole: string
  entity: string
  recordId: string
  timestamp: string
  comparison: { field: string; before: string; after: string } | null
  outcome?: 'succeeded' | 'rejected' | 'denied'
}
export type AuditSnapshot = { asOf: string; events: AuditEvent[] }
export interface DemoAuditService {
  readonly mode: 'demo'
  getEvents(): Promise<AuditSnapshot>
}
export type RealAuditPage = {
  items: AuditEvent[]
  total: number
  page: number
  pageSize: number
  asOfUtc: string
}
export type RealAuditDetails = { event: AuditEvent; changedFields: string[] }
export interface RealAuditService {
  readonly mode: 'real'
  list(view: AuditViewState, signal: AbortSignal): Promise<RealAuditPage>
  get(id: string, signal: AbortSignal): Promise<RealAuditDetails>
}
export type AdminAuditService = DemoAuditService | RealAuditService
