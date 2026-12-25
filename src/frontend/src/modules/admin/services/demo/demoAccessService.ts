import { accessData, newRolePermissionKeys } from '../../data/mocks/accessData.ts'
import type {
  AccessScope,
  AccessSnapshot,
  AdminAccessService,
  DirectoryAccount,
  DirectoryRole,
} from '../../types/accessTypes.ts'
import { validateAccount, validateNewRole, validatePermissions } from '../../utils/access.ts'
import { throwIfInvalid } from '../../utils/fieldErrors.ts'

const permissionError = { permissions: 'Use the available demo permission fields.' }

/** Sample accounts and roles in memory. Changes are lost when the page is loaded again. */
export function createDemoAccessService(): AdminAccessService {
  const data: AccessSnapshot = structuredClone(accessData)
  // The sample directory already contains U001 to U018.
  let nextAccountNumber = 19

  const editableAccount = (id: string) => {
    const account = data.accounts.find((item) => item.id === id)
    if (!account || account.roleId === 'administrator')
      throw new Error('This demo account cannot be changed.')
    return account
  }
  const locationName = (id: string) => data.locations.find((item) => item.id === id)!.name

  return {
    mode: 'demo',
    async getSnapshot() {
      return structuredClone(data)
    },
    async inviteUser(input) {
      throwIfInvalid(validateAccount(input, data))
      const account: DirectoryAccount = {
        id: `U${String(nextAccountNumber++).padStart(3, '0')}`,
        name: input.name.trim(),
        email: input.email.trim(),
        roleId: input.roleId,
        locationId: input.locationId,
        department: locationName(input.locationId),
        status: 'Pending',
      }
      data.accounts.push(account)
      return structuredClone(account)
    },
    async updateUser(id, input) {
      const account = editableAccount(id)
      throwIfInvalid(validateAccount(input, data, id))
      Object.assign(account, {
        name: input.name.trim(),
        email: input.email.trim(),
        roleId: input.roleId,
        locationId: input.locationId,
        department: locationName(input.locationId),
      })
      return structuredClone(account)
    },
    async deactivateUser(id) {
      editableAccount(id).status = 'Inactive'
    },
    async createRole(input, permissions) {
      throwIfInvalid({
        ...validateNewRole(input, data),
        ...(validatePermissions(permissions, newRolePermissionKeys) ? {} : permissionError),
      })
      const role: DirectoryRole = {
        id: `local-role-${crypto.randomUUID()}`,
        name: input.name.trim(),
        description: input.description.trim(),
        scope: input.scope as AccessScope,
        icon: 'rolePeople',
        permissions: structuredClone(permissions),
        origin: 'local',
      }
      data.roles.push(role)
      return structuredClone(role)
    },
    async savePermissions(roleId, permissions) {
      const role = data.roles.find((item) => item.id === roleId)
      const keys = role?.permissions.map((item) => item.key) ?? []
      if (!role || !validatePermissions(permissions, keys)) throwIfInvalid(permissionError)
      else role.permissions = structuredClone(permissions)
    },
  }
}
