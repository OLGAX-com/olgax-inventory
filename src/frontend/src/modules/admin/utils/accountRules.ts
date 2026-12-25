import { passwordRules } from '../../../shared/auth/passwordPolicy.ts'
import type {
  AccessSnapshot,
  AccountInput,
  DirectoryAccount,
  DirectoryLocation,
} from '../types/accessTypes.ts'
import { validateAccount } from './access.ts'
import { accountLimits, accountPhonePattern } from './adminLimits.ts'
import type { FieldErrors } from './fieldErrors.ts'

export const noLocation = 'unassigned'

/** The location types that a role can work at. A role that is not in this list has no location. */
const roleLocationTypes: Record<string, string[]> = {
  BranchManager: ['Branch'],
  BranchStaff: ['Branch'],
  WarehouseManager: ['Warehouse', 'Storage'],
  WarehouseStaff: ['Warehouse', 'Storage'],
}

export const isLocationAllowed = (roleId: string, location: DirectoryLocation) =>
  (roleLocationTypes[roleId] ?? []).includes(location.type ?? '')

export const assignableLocations = (data: AccessSnapshot, roleId: string) =>
  data.locations.filter(
    (location) => location.active && location.internal && isLocationAllowed(roleId, location),
  )

function locationError(roleId: string) {
  const types = roleLocationTypes[roleId]
  if (!types) return 'This role cannot be assigned a location.'
  return types.includes('Branch')
    ? 'Select an active branch.'
    : 'Select an active warehouse or storage location.'
}

/** Checks an account before it is sent. The API checks the same rules again. */
export function validateRealAccount(
  input: AccountInput,
  data: AccessSnapshot,
  { isNew, currentId }: { isNew: boolean; currentId?: string },
): FieldErrors {
  const errors = validateAccount(input, data, currentId)
  delete errors.locationId
  const allowed = assignableLocations(data, input.roleId)
  if (
    input.locationId !== noLocation &&
    !allowed.some((location) => location.id === input.locationId)
  )
    errors.locationId = locationError(input.roleId)

  const phone = input.phoneNumber?.trim() ?? ''
  if (phone && (phone.length > accountLimits.phone || !accountPhonePattern.test(phone)))
    errors.phoneNumber = 'Enter a valid phone number.'

  if (!isNew) return errors
  if ((input.username?.trim().length ?? 0) < accountLimits.usernameMinimum)
    errors.username = `Enter at least ${accountLimits.usernameMinimum} characters.`
  if (!passwordRules.every((rule) => rule.test(input.temporaryPassword ?? '')))
    errors.temporaryPassword =
      'Use at least eight characters with uppercase, lowercase, a number and a symbol.'
  if (input.temporaryPassword !== input.confirmTemporaryPassword)
    errors.confirmTemporaryPassword = 'Passwords must match.'
  return errors
}

/** A random ID is unique but can miss a character group, so the fixed letters add all of them. */
export const generateTemporaryPassword = () => `A!${crypto.randomUUID()}Z9a`

export const emptyAccount: AccountInput = {
  name: '',
  username: '',
  email: '',
  phoneNumber: '',
  roleId: '',
  locationId: noLocation,
  temporaryPassword: '',
  confirmTemporaryPassword: '',
  accountStatus: 'Active',
}

export const accountInput = (account: DirectoryAccount): AccountInput => ({
  name: account.name,
  username: '',
  email: account.email,
  phoneNumber: account.phoneNumber ?? '',
  roleId: account.roleId,
  locationId: account.locationId,
  accountStatus: account.status,
  // The API refuses the change when another Admin edited the account in the meantime.
  expectedConcurrencyStamp: account.concurrencyStamp,
})
