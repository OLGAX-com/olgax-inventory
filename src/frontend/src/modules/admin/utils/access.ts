import { accessLevels, accessScopes } from '../types/accessTypes.ts'
import type {
  AccessSnapshot,
  AccountInput,
  AdminPage,
  DirectoryFilters,
  NewRoleInput,
  PermissionKey,
  PermissionSetting,
} from '../types/accessTypes.ts'

export const emptyDirectoryFilters: DirectoryFilters = {
  search: '',
  roleId: '',
  locationId: '',
  status: '',
}
export function parseAdminPage(hash: string): AdminPage {
  if (hash === '#/admin/users') return 'users'
  if (hash === '#/admin/roles') return 'roles'
  if (hash === '#/admin/products') return 'products'
  if (hash === '#/admin/references') return 'references'
  if (hash === '#/admin/settings') return 'settings'
  if (hash === '#/admin/branches') return 'branches'
  if (hash === '#/admin/reports') return 'reports'
  if (hash === '#/admin/chat') return 'chat'
  if (hash === '#/admin/audit-logs') return 'audit-logs'
  return 'dashboard'
}
export const adminPageHash = (page: AdminPage) =>
  `#/admin/${page === 'dashboard' ? 'dashboard' : page}`
export function filterDirectory(data: AccessSnapshot, filters: DirectoryFilters) {
  const search = filters.search.trim().toLocaleLowerCase()
  return data.accounts.filter(
    (account) =>
      account.roleId !== 'administrator' &&
      (!filters.roleId || account.roleId === filters.roleId) &&
      (!filters.locationId || account.locationId === filters.locationId) &&
      (!filters.status || account.status === filters.status) &&
      (!search ||
        [
          account.id,
          account.name,
          account.email,
          account.department,
          data.locations.find((location) => location.id === account.locationId)?.name ?? '',
        ]
          .join(' ')
          .toLocaleLowerCase()
          .includes(search)),
  )
}
export class AccessValidationError extends Error {
  fields: Record<string, string>
  constructor(fields: Record<string, string>) {
    super('Check the highlighted demo fields.')
    this.fields = fields
  }
}
export function validateAccount(input: AccountInput, data: AccessSnapshot, currentId?: string) {
  const errors: Record<string, string> = {}
  if (!input.name.trim() || input.name.trim().length > 120)
    errors.name = 'Enter a full name of up to 120 characters.'
  const email = input.email.trim()
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    errors.email = 'Enter a valid work email.'
  else if (
    data.accounts.some(
      (account) => account.id !== currentId && account.email.toLowerCase() === email.toLowerCase(),
    )
  )
    errors.email = 'This email already exists in the demo directory.'
  if (!data.roles.some((role) => role.id === input.roleId)) errors.roleId = 'Select a demo role.'
  if (!data.locations.some((location) => location.id === input.locationId && location.active))
    errors.locationId = 'Select a location or External.'
  return errors
}
export function validateNewRole(input: NewRoleInput, data: AccessSnapshot) {
  const errors: Record<string, string> = {}
  if (!input.name.trim() || input.name.trim().length > 80)
    errors.name = 'Enter a role name of up to 80 characters.'
  else if (data.roles.some((role) => role.name.toLowerCase() === input.name.trim().toLowerCase()))
    errors.name = 'This role name already exists in the demo.'
  if (input.description.length > 300) errors.description = 'Use up to 300 characters.'
  if (!(accessScopes as readonly string[]).includes(input.scope))
    errors.scope = 'Select an access scope.'
  return errors
}
export function validatePermissions(permissions: PermissionSetting[], expected: PermissionKey[]) {
  return (
    permissions.length === expected.length &&
    new Set(permissions.map((setting) => setting.key)).size === expected.length &&
    permissions.every(
      (setting) =>
        expected.includes(setting.key) &&
        (setting.level === null || (accessLevels as readonly string[]).includes(setting.level)),
    )
  )
}
