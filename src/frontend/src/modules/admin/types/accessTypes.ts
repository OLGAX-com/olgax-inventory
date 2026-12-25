// Presentation contracts only. These are not JWT roles or a backend RBAC matrix.
export const adminPages = [
  'dashboard',
  'users',
  'roles',
  'products',
  'references',
  'settings',
  'branches',
  'reports',
  'chat',
  'audit-logs',
] as const
export type AdminPage = (typeof adminPages)[number]
export type AccountStatus = 'Active' | 'Pending' | 'Inactive'
export const accessScopes = ['Organization-wide', 'Branch Level', 'Warehouse Level'] as const
export type AccessScope = (typeof accessScopes)[number]
export const accessLevels = ['No Access', 'View Only', 'Create & View', 'Request Only'] as const
export type AccessLevel = (typeof accessLevels)[number]
export const permissionNames = {
  userAccounts: 'User Accounts',
  productCatalog: 'Product Catalog',
  purchaseOrders: 'Purchase Orders',
  branchInventory: 'Branch Inventory',
  stockRequests: 'Stock Requests',
  stockAdjustments: 'Stock Adjustments',
  warehouseTransfers: 'Warehouse Transfers',
  reportsAudit: 'Reports & Audit',
} as const
export type PermissionKey = keyof typeof permissionNames
export type PermissionSetting = { key: PermissionKey; level: AccessLevel | null; revision?: number }
export type DirectoryRole = {
  id: string
  name: string
  description: string
  scope: AccessScope | null
  icon: 'roleAdmin' | 'roleBranch' | 'rolePurchasing' | 'roleWarehouse' | 'rolePeople'
  permissions: PermissionSetting[]
  origin: 'fixture' | 'local'
  assignable?: boolean
}
export type DirectoryAccount = {
  id: string
  name: string
  email: string
  roleId: string
  locationId: string
  department: string
  status: AccountStatus
  phoneNumber?: string | null
  emailVerified?: boolean
  concurrencyStamp?: string
  setupRequired?: boolean
}
export type DirectoryLocation = {
  id: string
  name: string
  internal: boolean
  active: boolean
  type?: string
}
export type AccessSnapshot = {
  accounts: DirectoryAccount[]
  roles: DirectoryRole[]
  locations: DirectoryLocation[]
}
export type AccountInput = {
  name: string
  username?: string
  email: string
  phoneNumber?: string
  roleId: string
  locationId: string
  temporaryPassword?: string
  confirmTemporaryPassword?: string
  accountStatus?: AccountStatus
  expectedConcurrencyStamp?: string
}
export type NewRoleInput = { name: string; description: string; scope: string }
export type DirectoryFilters = {
  search: string
  roleId: string
  locationId: string
  status: string
}

export interface AdminAccessService {
  readonly mode: 'demo' | 'real'
  getSnapshot(): Promise<AccessSnapshot>
  inviteUser(input: AccountInput): Promise<DirectoryAccount>
  updateUser(id: string, input: AccountInput): Promise<DirectoryAccount>
  deactivateUser(id: string): Promise<void>
  createRole(input: NewRoleInput, permissions: PermissionSetting[]): Promise<DirectoryRole>
  savePermissions(roleId: string, permissions: PermissionSetting[]): Promise<void>
}
