import type { AppMode } from '../../../app/config.ts'
import type { Session } from '../../../services/auth.ts'
import type {
  AccountInput,
  AdminAccessService,
  DirectoryAccount,
  DirectoryLocation,
  DirectoryRole,
  PermissionSetting,
} from '../types/accessTypes.ts'
import { noLocation } from '../utils/accountRules.ts'
import { createAdminApi } from './adminApi.ts'
import { createDemoAccessService } from './demo/demoAccessService.ts'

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
  concurrencyStamp?: string
  setupRequired?: boolean
}
type RoleReply = {
  name: string
  displayName: string
  assignable: boolean
  permissions: { key: string; level: string | null; revision: number }[]
}
type LocationReply = { id: string; name: string; type: string; status: string }

const usersPath = '/api/admin/users'
const userPath = (id: string) => `${usersPath}/${encodeURIComponent(id)}`

const roleIcons: Record<string, DirectoryRole['icon']> = {
  Admin: 'roleAdmin',
  BranchManager: 'roleBranch',
  WarehouseManager: 'roleWarehouse',
  WarehouseStaff: 'roleWarehouse',
  PurchasingManager: 'rolePurchasing',
}

function roleScope(name: string): DirectoryRole['scope'] {
  if (name.startsWith('Branch')) return 'Branch Level'
  if (name.startsWith('Warehouse')) return 'Warehouse Level'
  return null
}

const toRole = (role: RoleReply): DirectoryRole => ({
  id: role.name,
  name: role.displayName,
  description: `System role · ${role.name}`,
  scope: roleScope(role.name),
  icon: roleIcons[role.name] ?? 'rolePeople',
  assignable: role.assignable,
  origin: 'local',
  permissions: role.permissions as PermissionSetting[],
})

const toAccount = (user: UserReply): DirectoryAccount => ({
  id: user.id,
  name: user.fullName,
  email: user.workEmail,
  // The user table hides administrators by this ID. It is the same ID as in the demo data.
  roleId: user.role === 'Admin' ? 'administrator' : user.role,
  locationId: user.locationId ?? noLocation,
  department: user.locationName ?? 'No location assigned',
  status: user.accountStatus,
  phoneNumber: user.phoneNumber,
  emailVerified: user.emailVerified,
  concurrencyStamp: user.concurrencyStamp,
  setupRequired: user.setupRequired,
})

const toLocation = (location: LocationReply): DirectoryLocation => ({
  id: location.id,
  name: location.name,
  type: location.type,
  internal: true,
  active: location.status === 'Active',
})
const noLocationOption: DirectoryLocation = {
  id: noLocation,
  name: 'No location assigned',
  type: 'Unassigned',
  internal: true,
  active: true,
}

/** The fields that a new and an edited account have in common. */
const accountBody = (input: AccountInput) => ({
  fullName: input.name,
  workEmail: input.email,
  phoneNumber: input.phoneNumber || null,
  role: input.roleId,
  accountStatus: input.accountStatus ?? 'Active',
  locationId: input.locationId === noLocation ? null : input.locationId,
})

export function createAdminAccessService(
  sessionOrMode: Session | AppMode,
  onSessionRejected?: (session: Session) => void,
): AdminAccessService {
  const session = typeof sessionOrMode === 'string' ? null : sessionOrMode
  if ((session?.mode ?? sessionOrMode) === 'demo') return createDemoAccessService()

  const api = createAdminApi(session, {
    name: 'User Accounts',
    failure: 'The account operation could not be completed. Try again.',
    onSessionRejected,
  })
  return {
    mode: 'real',
    async getSnapshot() {
      const [users, roles, locations] = await Promise.all([
        api<UserReply[]>(usersPath),
        api<RoleReply[]>(`${usersPath}/roles`),
        api<LocationReply[]>('/api/admin/locations'),
      ])
      return {
        accounts: users.map(toAccount),
        roles: roles.map(toRole),
        locations: [...locations.map(toLocation), noLocationOption],
      }
    },
    async inviteUser(input) {
      const body = {
        ...accountBody(input),
        username: input.username,
        temporaryPassword: input.temporaryPassword,
        confirmTemporaryPassword: input.confirmTemporaryPassword,
      }
      return toAccount(await api<UserReply>(usersPath, { method: 'POST', body }))
    },
    async updateUser(id, input) {
      const body = {
        ...accountBody(input),
        expectedConcurrencyStamp: input.expectedConcurrencyStamp,
      }
      return toAccount(await api<UserReply>(userPath(id), { method: 'PUT', body }))
    },
    async deactivateUser(id) {
      // The API has only one update call, so the other fields are read first and sent back unchanged.
      const user = await api<UserReply>(userPath(id))
      const body = {
        fullName: user.fullName,
        workEmail: user.workEmail,
        phoneNumber: user.phoneNumber,
        role: user.role,
        accountStatus: 'Inactive',
        locationId: user.locationId,
        expectedConcurrencyStamp: user.concurrencyStamp,
      }
      await api(userPath(id), { method: 'PUT', body })
    },
    async createRole() {
      throw new Error(
        'Real mode uses the seven fixed roles, so a role cannot be added. No demo fallback in REAL mode.',
      )
    },
    async savePermissions(roleId, permissions) {
      const body = {
        permissions: permissions.map((item) => ({
          key: item.key,
          level: item.level,
          revision: item.revision ?? 0,
        })),
      }
      await api(`${usersPath}/roles/${encodeURIComponent(roleId)}/permissions`, {
        method: 'PUT',
        body,
      })
    },
  }
}
