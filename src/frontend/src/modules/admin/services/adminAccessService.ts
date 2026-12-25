import type { AppMode } from '../../../app/config.ts'
import type { Session } from '../../../services/auth.ts'
import type {
  AdminAccessService,
  AccessScope,
  AccountInput,
  AccessSnapshot,
  DirectoryAccount,
  DirectoryRole,
  PermissionSetting,
} from '../types/accessTypes.ts'
import { accessData, newRolePermissionKeys } from '../data/mocks/accessData.ts'
import {
  AccessValidationError,
  validateAccount,
  validateNewRole,
  validatePermissions,
} from '../utils/access.ts'

type UserReply = {
  id: string
  fullName: string
  username: string
  workEmail: string
  phoneNumber?: string | null
  role: string
  accountStatus: 'Active' | 'Inactive'
  emailVerified: boolean
  locationId: string | null
  locationName?: string | null
  locationType?: string | null
  concurrencyStamp?: string
  setupRequired?: boolean
}

export function createAdminAccessService(sessionOrMode: Session | AppMode): AdminAccessService {
  const mode: AppMode = typeof sessionOrMode === 'string' ? sessionOrMode : sessionOrMode.mode
  const accessToken =
    typeof sessionOrMode === 'string'
      ? undefined
      : sessionOrMode.mode === 'real'
        ? sessionOrMode.accessToken
        : undefined
  const data: AccessSnapshot =
    mode === 'demo' ? structuredClone(accessData) : { accounts: [], roles: [], locations: [] }
  let nextAccount = 19

  const guard = () => {
    if (mode === 'real' && !accessToken)
      throw new Error(
        'Real mode account operations require an authenticated Admin session. No demo fallback in REAL mode.',
      )
  }
  async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
    guard()
    const headers = new Headers(init.headers)
    headers.set('Authorization', `Bearer ${accessToken}`)
    if (init.body) headers.set('Content-Type', 'application/json')
    const response = await fetch(path, { ...init, headers })
    const body = (await response.json().catch(() => null)) as (T & { message?: string }) | null
    if (!response.ok)
      throw new Error(
        body?.message ||
          'The account operation could not be completed. Check the details and access, then retry.',
      )
    return body as T
  }
  const mapRealAccount = (item: UserReply): DirectoryAccount => ({
    id: item.id,
    name: item.fullName,
    email: item.workEmail,
    roleId: item.role === 'Admin' ? 'administrator' : item.role,
    locationId: item.locationId ?? 'unassigned',
    department: item.locationName ?? 'No location assigned',
    status: item.accountStatus,
    phoneNumber: item.phoneNumber,
    emailVerified: item.emailVerified,
    concurrencyStamp: item.concurrencyStamp,
    setupRequired: item.setupRequired,
  })
  const editableDemoAccount = (id: string) => {
    if (mode !== 'demo') throw new Error('Real mode account operations require the backend API.')
    const account = data.accounts.find((item) => item.id === id)
    if (!account || account.roleId === 'administrator')
      throw new Error('This demo account cannot be changed.')
    return account
  }

  return {
    mode,
    async getSnapshot() {
      if (mode === 'demo') return structuredClone(data)
      guard()
      const [users, roles, backendLocations] = await Promise.all([
        api<UserReply[]>('/api/admin/users'),
        api<
          Array<{
            id: string
            name: string
            displayName: string
            assignable: boolean
            permissions: Array<{ key: string; level: string | null; revision: number }>
          }>
        >('/api/admin/users/roles'),
        api<Array<{ id: string; name: string; type: string; status: string }>>(
          '/api/admin/locations',
        ),
      ])
      const icon = (name: string): DirectoryRole['icon'] =>
        name.startsWith('Branch')
          ? name === 'BranchManager'
            ? 'roleBranch'
            : 'rolePeople'
          : name.startsWith('Warehouse')
            ? 'roleWarehouse'
            : name === 'PurchasingManager'
              ? 'rolePurchasing'
              : name === 'Admin'
                ? 'roleAdmin'
                : 'rolePeople'
      const mappedRoles: DirectoryRole[] = roles.map((role) => ({
        id: role.name,
        name: role.displayName,
        description: `System role · ${role.name}`,
        scope: role.name.startsWith('Branch')
          ? 'Branch Level'
          : role.name.startsWith('Warehouse')
            ? 'Warehouse Level'
            : null,
        icon: icon(role.name),
        assignable: role.assignable,
        origin: 'local',
        permissions: role.permissions.map((setting) => ({
          key: setting.key as PermissionSetting['key'],
          level: setting.level as PermissionSetting['level'],
          revision: setting.revision,
        })),
      }))
      const locations = backendLocations.map((location) => ({
        id: location.id,
        name: location.name,
        type: location.type,
        internal: true,
        active: location.status === 'Active',
      }))
      locations.push({
        id: 'unassigned',
        name: 'No location assigned',
        type: 'Unassigned',
        internal: true,
        active: true,
      })
      return { accounts: users.map(mapRealAccount), roles: mappedRoles, locations }
    },
    async inviteUser(input: AccountInput) {
      if (mode === 'demo') {
        const errors = validateAccount(input, data)
        if (Object.keys(errors).length) throw new AccessValidationError(errors)
        const location = data.locations.find((item) => item.id === input.locationId)!
        const account = {
          id: `U${String(nextAccount++).padStart(3, '0')}`,
          name: input.name.trim(),
          email: input.email.trim(),
          roleId: input.roleId,
          locationId: input.locationId,
          department: location.name,
          status: 'Pending' as const,
        }
        data.accounts.push(account)
        return structuredClone(account)
      }
      guard()
      const created = await api<UserReply>('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          fullName: input.name,
          username: input.username,
          workEmail: input.email,
          phoneNumber: input.phoneNumber || null,
          role: input.roleId,
          temporaryPassword: input.temporaryPassword,
          confirmTemporaryPassword: input.confirmTemporaryPassword,
          accountStatus: input.accountStatus ?? 'Active',
          locationId: input.locationId === 'unassigned' ? null : input.locationId,
        }),
      })
      return mapRealAccount(created)
    },
    async updateUser(id, input) {
      if (mode === 'demo') {
        const account = editableDemoAccount(id)
        const errors = validateAccount(input, data, id)
        if (Object.keys(errors).length) throw new AccessValidationError(errors)
        const location = data.locations.find((item) => item.id === input.locationId)!
        Object.assign(account, {
          name: input.name.trim(),
          email: input.email.trim(),
          roleId: input.roleId,
          locationId: input.locationId,
          department: location.name,
        })
        return structuredClone(account)
      }
      guard()
      const updated = await api<UserReply>(`/api/admin/users/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify({
          fullName: input.name,
          workEmail: input.email,
          phoneNumber: input.phoneNumber || null,
          role: input.roleId,
          accountStatus: input.accountStatus ?? 'Active',
          locationId: input.locationId === 'unassigned' ? null : input.locationId,
          expectedConcurrencyStamp: input.expectedConcurrencyStamp,
        }),
      })
      return mapRealAccount(updated)
    },
    async deactivateUser(id) {
      if (mode === 'demo') {
        editableDemoAccount(id).status = 'Inactive'
        return
      }
      guard()
      const current = await api<UserReply>(`/api/admin/users/${encodeURIComponent(id)}`)
      await api<UserReply>(`/api/admin/users/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify({
          fullName: current.fullName,
          workEmail: current.workEmail,
          phoneNumber: current.phoneNumber,
          role: current.role,
          accountStatus: 'Inactive',
          locationId: current.locationId,
          expectedConcurrencyStamp: current.concurrencyStamp,
        }),
      })
    },
    async createRole(input, permissions) {
      if (mode === 'real')
        throw new Error(
          'Real mode uses the seven fixed ASP.NET Core Identity roles; adding roles is not supported. No demo fallback in REAL mode.',
        )
      const errors = validateNewRole(input, data)
      if (!validatePermissions(permissions, newRolePermissionKeys))
        errors.permissions = 'Use the available demo permission fields.'
      if (Object.keys(errors).length) throw new AccessValidationError(errors)
      const role = {
        id: `local-role-${crypto.randomUUID()}`,
        name: input.name.trim(),
        description: input.description.trim(),
        scope: input.scope as AccessScope,
        icon: 'rolePeople' as const,
        permissions: structuredClone(permissions),
        origin: 'local' as const,
      }
      data.roles.push(role)
      return structuredClone(role)
    },
    async savePermissions(roleId, permissions) {
      if (mode === 'real') {
        await api(`/api/admin/users/roles/${encodeURIComponent(roleId)}/permissions`, {
          method: 'PUT',
          body: JSON.stringify({
            permissions: permissions.map((item) => ({
              key: item.key,
              level: item.level,
              revision: item.revision ?? 0,
            })),
          }),
        })
        return
      }
      const role = data.roles.find((item) => item.id === roleId)
      if (
        !role ||
        !validatePermissions(
          permissions,
          role.permissions.map((item) => item.key),
        )
      )
        throw new AccessValidationError({
          permissions: 'Use the available demo permission fields.',
        })
      role.permissions = structuredClone(permissions)
    },
  }
}
