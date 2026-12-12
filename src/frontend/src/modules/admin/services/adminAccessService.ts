import type { AppMode } from '../../../app/config.ts'
import type { Session } from '../../../services/auth.ts'
import type { AdminAccessService, AccessScope, AccountInput, AccessSnapshot, DirectoryAccount } from '../types/accessTypes.ts'
import { accessData, newRolePermissionKeys } from '../data/mocks/accessData.ts'
import { AccessValidationError, validateAccount, validateNewRole, validatePermissions } from '../utils/access.ts'

export function createAdminAccessService(sessionOrMode: Session | AppMode): AdminAccessService {
  const mode: AppMode = typeof sessionOrMode === 'string' ? sessionOrMode : sessionOrMode.mode
  const accessToken = typeof sessionOrMode === 'string' ? undefined : sessionOrMode.mode === 'real' ? sessionOrMode.accessToken : undefined

  // One isolated in-memory instance per mounted Admin session. No localStorage,
  // credentials, fetch, Identity role updates, invitations, or permission grants.
  const data = structuredClone(accessData)
  let nextAccount = 19
  const realRoles: AccessSnapshot['roles'] = [
    { id: 'BranchManager', name: 'Branch Manager', description: 'Branch operations', scope: 'Branch Level', icon: 'roleBranch', permissions: [], origin: 'fixture' },
    { id: 'BranchStaff', name: 'Branch Staff', description: 'Branch stock operations', scope: 'Branch Level', icon: 'rolePeople', permissions: [], origin: 'fixture' },
    { id: 'PurchasingManager', name: 'Purchasing Manager', description: 'Purchasing operations', scope: null, icon: 'rolePurchasing', permissions: [], origin: 'fixture' },
    { id: 'WarehouseManager', name: 'Warehouse Manager', description: 'Warehouse operations', scope: 'Warehouse Level', icon: 'roleWarehouse', permissions: [], origin: 'fixture' },
    { id: 'WarehouseStaff', name: 'Warehouse Staff', description: 'Warehouse stock operations', scope: 'Warehouse Level', icon: 'roleWarehouse', permissions: [], origin: 'fixture' },
    { id: 'Supplier', name: 'Supplier', description: 'Supplier portal', scope: null, icon: 'rolePeople', permissions: [], origin: 'fixture' },
  ]
  async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers)
    if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)
    if (init.body) headers.set('Content-Type', 'application/json')
    const response = await fetch(path, { ...init, headers })
    const body = await response.json().catch(() => null) as (T & { message?: string }) | null
    if (!response.ok) throw new Error(body?.message || 'The account operation could not be completed.')
    return body as T
  }
  const mapRealAccount = (item: { id: string; fullName: string; username: string; workEmail: string; role: string; accountStatus: 'Active' | 'Inactive'; emailVerified: boolean }): DirectoryAccount => ({
    id: item.id, name: item.fullName, email: item.workEmail, roleId: item.role,
    locationId: 'unassigned', department: 'Location assignment not configured', status: item.accountStatus,
  })
  const guard = () => { if (mode !== 'demo') throw new Error(accessToken ? 'Admin access API is unavailable. No demo fallback in REAL mode.' : 'Real mode account operations require an authenticated Admin session. No demo fallback in REAL mode.') }
  const editableAccount = (id: string) => {
    guard()
    const account = data.accounts.find(item => item.id === id)
    if (!account || account.roleId === 'administrator') throw new Error('This demo account cannot be changed.')
    return account
  }
  return {
    mode,
    async getSnapshot() {
      if (mode === 'demo') return structuredClone(data)
      guard()
      const users = await api<Array<{ id: string; fullName: string; username: string; workEmail: string; role: string; accountStatus: 'Active' | 'Inactive'; emailVerified: boolean }>>('/api/admin/users')
      const locations = data.locations.map(location => location)
      locations.push({ id: 'unassigned', name: 'No location assigned', internal: true, active: true })
      return { accounts: users.map(mapRealAccount), roles: realRoles, locations }
    },
    async inviteUser(input: AccountInput) {
      if (mode === 'demo') {
        const errors = validateAccount(input, data)
        if (Object.keys(errors).length) throw new AccessValidationError(errors)
        const account = { id: `U${String(nextAccount++).padStart(3, '0')}`, name: input.name.trim(), email: input.email.trim(), roleId: input.roleId, locationId: input.locationId,
          department: data.locations.find(location => location.id === input.locationId)!.name, status: 'Pending' as const }
        data.accounts.push(account)
        return structuredClone(account)
      }
      guard()
      const created = await api<{ id: string; fullName: string; username: string; workEmail: string; role: string; accountStatus: 'Active' | 'Inactive'; emailVerified: boolean }>('/api/admin/users', {
        method: 'POST', body: JSON.stringify({ fullName: input.name, username: input.username, workEmail: input.email,
          role: input.roleId, temporaryPassword: input.temporaryPassword, confirmTemporaryPassword: input.confirmTemporaryPassword,
          accountStatus: input.accountStatus ?? 'Active' })
      })
      return mapRealAccount(created)
    },
    async updateUser(id, input: AccountInput) {
      if (mode === 'demo') {
        const account = editableAccount(id)
        const errors = validateAccount(input, data, id)
        if (Object.keys(errors).length) throw new AccessValidationError(errors)
        Object.assign(account, { name: input.name.trim(), email: input.email.trim(), roleId: input.roleId, locationId: input.locationId, department: data.locations.find(location => location.id === input.locationId)!.name })
        return structuredClone(account)
      }
      guard()
      const updated = await api<{ id: string; fullName: string; username: string; workEmail: string; role: string; accountStatus: 'Active' | 'Inactive'; emailVerified: boolean }>(`/api/admin/users/${encodeURIComponent(id)}`, {
        method: 'PUT', body: JSON.stringify({ fullName: input.name, workEmail: input.email, role: input.roleId, accountStatus: input.accountStatus ?? 'Active' })
      })
      return mapRealAccount(updated)
    },
    async deactivateUser(id) {
      if (mode === 'demo') { editableAccount(id).status = 'Inactive'; return }
      guard()
      const current = await api<{ id: string; fullName: string; username: string; workEmail: string; role: string; accountStatus: 'Active' | 'Inactive'; emailVerified: boolean }>(`/api/admin/users/${encodeURIComponent(id)}`)
      await api(`/api/admin/users/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ fullName: current.fullName, workEmail: current.workEmail, role: current.role, accountStatus: 'Inactive' }) })
    },
    async createRole(input, permissions) {
      guard()
      const errors = validateNewRole(input, data)
      if (!validatePermissions(permissions, newRolePermissionKeys)) errors.permissions = 'Use the six available demo permission fields.'
      if (Object.keys(errors).length) throw new AccessValidationError(errors)
      const role = { id: `local-role-${crypto.randomUUID()}`, name: input.name.trim(), description: input.description.trim(), scope: input.scope as AccessScope, icon: 'rolePeople' as const, permissions: structuredClone(permissions), origin: 'local' as const }
      data.roles.push(role)
      return structuredClone(role)
    },
    async savePermissions(roleId, permissions) {
      guard()
      const role = data.roles.find(item => item.id === roleId)
      if (!role || !validatePermissions(permissions, role.permissions.map(setting => setting.key))) throw new AccessValidationError({ permissions: 'Use the available demo permission fields.' })
      role.permissions = structuredClone(permissions)
    },
  }
}
