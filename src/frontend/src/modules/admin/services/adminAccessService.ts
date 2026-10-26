import type { AppMode } from '../../../app/config.ts'
import type { AdminAccessService, AccessScope } from '../accessTypes.ts'
import { accessData, newRolePermissionKeys } from '../mocks/accessData.ts'
import { AccessValidationError, validateAccount, validateNewRole, validatePermissions } from '../utils/access.ts'

export function createAdminAccessService(mode: AppMode): AdminAccessService {
  // One isolated in-memory instance per mounted Admin session. No localStorage,
  // credentials, fetch, Identity role updates, invitations, or permission grants.
  const data = structuredClone(accessData)
  let nextAccount = 19
  const guard = () => { if (mode !== 'demo') throw new Error('Admin access API is unavailable. No demo fallback in REAL mode.') }
  const editableAccount = (id: string) => {
    guard()
    const account = data.accounts.find(item => item.id === id)
    if (!account || account.roleId === 'administrator') throw new Error('This demo account cannot be changed.')
    return account
  }
  return {
    async getSnapshot() { guard(); return structuredClone(data) },
    async inviteUser(input) {
      guard()
      const errors = validateAccount(input, data)
      if (Object.keys(errors).length) throw new AccessValidationError(errors)
      const account = { id: `U${String(nextAccount++).padStart(3, '0')}`, name: input.name.trim(), email: input.email.trim(), roleId: input.roleId, locationId: input.locationId,
        department: data.locations.find(location => location.id === input.locationId)!.name, status: 'Pending' as const }
      data.accounts.push(account)
      return structuredClone(account)
    },
    async updateUser(id, input) {
      const account = editableAccount(id)
      const errors = validateAccount(input, data, id)
      if (Object.keys(errors).length) throw new AccessValidationError(errors)
      Object.assign(account, { name: input.name.trim(), email: input.email.trim(), roleId: input.roleId, locationId: input.locationId, department: data.locations.find(location => location.id === input.locationId)!.name })
      return structuredClone(account)
    },
    async deactivateUser(id) { editableAccount(id).status = 'Inactive' },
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
