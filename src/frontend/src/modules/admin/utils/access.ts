import { accessLevels, accessScopes, adminPages } from '../types/accessTypes.ts'
import { emailPattern, accountLimits, nameLimit, roleLimits } from './adminLimits.ts'
import type {
  AccessSnapshot,
  AccountInput,
  AdminPage,
  DirectoryFilters,
  NewRoleInput,
  PermissionKey,
  PermissionSetting,
} from '../types/accessTypes.ts'
import type { FieldErrors } from './fieldErrors.ts'

export const emptyDirectoryFilters: DirectoryFilters = {
  search: '',
  roleId: '',
  locationId: '',
  status: '',
}

export function parseAdminPage(hash: string): AdminPage {
  return adminPages.find((page) => adminPageHash(page) === hash) ?? 'dashboard'
}
export const adminPageHash = (page: AdminPage) => `#/admin/${page}`

export const roleName = (data: AccessSnapshot, id: string) =>
  data.roles.find((role) => role.id === id)?.name ?? 'Unknown role'
export const locationName = (data: AccessSnapshot, id: string) =>
  data.locations.find((location) => location.id === id)?.name ?? 'Unknown location'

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

export function validateAccount(input: AccountInput, data: AccessSnapshot, currentId?: string) {
  const errors: FieldErrors = {}
  if (!input.name.trim() || input.name.trim().length > nameLimit)
    errors.name = `Enter a full name of up to ${nameLimit} characters.`
  const email = input.email.trim()
  if (email.length > accountLimits.email || !emailPattern.test(email))
    errors.email = 'Enter a valid work email.'
  else if (
    data.accounts.some(
      (account) => account.id !== currentId && account.email.toLowerCase() === email.toLowerCase(),
    )
  )
    errors.email = 'This work email is already registered.'
  if (!data.roles.some((role) => role.id === input.roleId)) errors.roleId = 'Select a role.'
  if (!data.locations.some((location) => location.id === input.locationId && location.active))
    errors.locationId = 'Select an active location.'
  return errors
}

export function validateNewRole(input: NewRoleInput, data: AccessSnapshot) {
  const errors: FieldErrors = {}
  if (!input.name.trim() || input.name.trim().length > roleLimits.name)
    errors.name = `Enter a role name of up to ${roleLimits.name} characters.`
  else if (data.roles.some((role) => role.name.toLowerCase() === input.name.trim().toLowerCase()))
    errors.name = 'This role name already exists.'
  if (input.description.length > roleLimits.description)
    errors.description = `Use up to ${roleLimits.description} characters.`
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
