import { test } from 'node:test'
import { withoutLayout } from './source-text.ts'
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { createAdminAccessService } from '../src/modules/admin/services/adminAccessService.ts'
import { adminAccessAssets } from '../src/modules/admin/assets/accessAssets.ts'
import {
  accessData,
  newRolePermissionKeys,
  unconfiguredPermissions,
} from '../src/modules/admin/data/mocks/accessData.ts'
import {
  adminPageHash,
  emptyDirectoryFilters,
  filterDirectory,
  parseAdminPage,
} from '../src/modules/admin/utils/access.ts'
import { mockAuthService } from '../src/services/mock/authService.ts'
import { demoUsers } from '../src/services/mock/data/demoUsers.ts'
import { FieldValidationError } from '../src/modules/admin/utils/fieldErrors.ts'

const invitation = () => ({
  name: ' Demo Tester ',
  email: ' tester@organization.example ',
  roleId: 'branch-staff',
  locationId: 'branch-01',
})
const roleInput = () => ({
  name: 'Stock Auditor',
  description: 'Local demo role',
  scope: 'Branch Level',
})

test('directory fixtures reconcile with the Figma KPIs, first page and five-page count', async () => {
  const data = await createAdminAccessService('demo').getSnapshot()
  assert.equal(data.accounts.length, 18)
  assert.equal(data.roles.length, 6)
  assert.equal(data.accounts.filter((account) => account.status === 'Pending').length, 2)
  assert.equal(data.locations.filter((location) => location.active && location.internal).length, 4)
  const directory = filterDirectory(data, emptyDirectoryFilters)
  assert.equal(directory.length, 17)
  assert.deepEqual(
    directory.slice(0, 4).map((account) => account.name),
    ['Dilini Fernando', 'Kasun Silva', 'Tharushi Jayawardena', 'Amaya Perera'],
  )
  assert.equal(Math.ceil(directory.length / 4), 5)
  for (const account of data.accounts) {
    assert.ok(data.roles.some((role) => role.id === account.roleId))
    assert.ok(data.locations.some((location) => location.id === account.locationId))
  }
})

test('directory search is case insensitive and combines all role/location/status filters', () => {
  for (const search of ['DILINI', 'dilini@aurevix.example', ' U002 '])
    assert.deepEqual(
      filterDirectory(accessData, { ...emptyDirectoryFilters, search }).map(
        (account) => account.id,
      ),
      ['U002'],
    )
  const rows = filterDirectory(accessData, {
    search: 'branch 01',
    roleId: 'branch-staff',
    locationId: 'branch-01',
    status: 'Active',
  })
  assert.ok(rows.length > 1)
  assert.ok(
    rows.every(
      (account) =>
        account.roleId === 'branch-staff' &&
        account.locationId === 'branch-01' &&
        account.status === 'Active',
    ),
  )
  assert.equal(
    filterDirectory(accessData, { ...emptyDirectoryFilters, search: '<script>no such account' })
      .length,
    0,
  )
  assert.equal(
    filterDirectory(accessData, { ...emptyDirectoryFilters, roleId: 'administrator' }).length,
    0,
  )
})

test('demo invitation validates references and uniqueness, stays Pending and never changes authentication', async () => {
  const service = createAdminAccessService('demo')
  const admin = demoUsers.find((user) => user.role === 'Admin')!
  const authBefore = await mockAuthService.signIn({
    mode: 'demo',
    username: admin.username,
    password: admin.password,
  })
  const account = await service.inviteUser(invitation())
  assert.equal(account.name, 'Demo Tester')
  assert.equal(account.email, 'tester@organization.example')
  assert.equal(account.status, 'Pending')
  assert.equal((await service.getSnapshot()).accounts.length, 19)
  await assert.rejects(
    service.inviteUser({ ...invitation(), email: 'TESTER@ORGANIZATION.EXAMPLE' }),
    FieldValidationError,
  )
  for (const invalid of [
    { name: ' ' },
    { email: 'invalid' },
    { roleId: 'not-a-role' },
    { locationId: 'not-a-location' },
  ])
    await assert.rejects(service.inviteUser({ ...invitation(), ...invalid }), FieldValidationError)
  assert.deepEqual(
    await mockAuthService.signIn({
      mode: 'demo',
      username: admin.username,
      password: admin.password,
    }),
    authBefore,
  )
})

test('local account updates and deactivation preserve the initial Admin and reset in a fresh session', async () => {
  const service = createAdminAccessService('demo')
  const updated = await service.updateUser('U002', {
    name: 'Demo Updated',
    email: 'updated@aurevix.example',
    roleId: 'branch-staff',
    locationId: 'branch-02',
  })
  assert.equal(updated.locationId, 'branch-02')
  await service.deactivateUser('U002')
  assert.equal(
    (await service.getSnapshot()).accounts.find((account) => account.id === 'U002')?.status,
    'Inactive',
  )
  await assert.rejects(
    service.updateUser('U003', { ...invitation(), email: updated.email }),
    FieldValidationError,
  )
  await assert.rejects(service.deactivateUser('U001'), /cannot be changed/)
  await assert.rejects(service.updateUser('missing', invitation()), /cannot be changed/)
  assert.equal(
    (await createAdminAccessService('demo').getSnapshot()).accounts.find(
      (account) => account.id === 'U002',
    )?.name,
    'Dilini Fernando',
  )
})

test('new-role access is unconfigured by default and edit/save rejects unknown or duplicate permissions', async () => {
  const service = createAdminAccessService('demo')
  const settings = unconfiguredPermissions(newRolePermissionKeys)
  const role = await service.createRole(roleInput(), settings)
  assert.ok(role.permissions.every((setting) => setting.level === null))
  assert.equal((await service.getSnapshot()).roles.length, 7)
  await assert.rejects(
    service.createRole({ ...roleInput(), name: ' stock AUDITOR ' }, settings),
    FieldValidationError,
  )
  await assert.rejects(
    service.createRole(
      { ...roleInput(), name: 'Unknown Scope', scope: 'Global access grant' },
      settings,
    ),
    FieldValidationError,
  )
  await assert.rejects(
    service.savePermissions(role.id, [{ key: 'userAccounts', level: 'Full Access' } as never]),
    FieldValidationError,
  )
  await assert.rejects(
    service.savePermissions(
      role.id,
      settings.map(() => ({ key: 'userAccounts', level: null })),
    ),
    FieldValidationError,
  )
  const branch = (await service.getSnapshot()).roles.find((item) => item.id === 'branch-staff')!
  branch.permissions[0].level = 'View Only'
  await service.savePermissions(branch.id, branch.permissions)
  assert.equal(
    (await service.getSnapshot()).roles.find((item) => item.id === branch.id)?.permissions[0].level,
    'View Only',
  )
  assert.equal(
    accessData.roles.find((item) => item.id === branch.id)?.permissions[0].level,
    'No Access',
  )
  assert.equal((await createAdminAccessService('demo').getSnapshot()).roles.length, 6)
})

test('every REAL access operation rejects without network requests or mock fallback', async () => {
  const original = globalThis.fetch
  let requests = 0
  globalThis.fetch = async () => {
    requests++
    throw new Error('Network forbidden')
  }
  try {
    const real = createAdminAccessService('real')
    const settings = unconfiguredPermissions(newRolePermissionKeys)
    for (const operation of [
      () => real.getSnapshot(),
      () => real.inviteUser(invitation()),
      () => real.updateUser('U002', invitation()),
      () => real.deactivateUser('U002'),
      () => real.createRole(roleInput(), settings),
      () => real.savePermissions('branch-staff', settings),
    ])
      await assert.rejects(operation(), /No demo fallback in REAL mode/)
    const demo = createAdminAccessService('demo')
    await demo.inviteUser(invitation())
    const snapshot = await demo.getSnapshot()
    snapshot.accounts.length = 0
    assert.equal((await demo.getSnapshot()).accounts.length, 19)
    assert.equal(requests, 0)
  } finally {
    globalThis.fetch = original
  }
})

test('Real Mode maps all backend role identifiers and sends permission edits for the selected role', async () => {
  const roleNames = [
    'Admin',
    'BranchManager',
    'BranchStaff',
    'PurchasingManager',
    'WarehouseManager',
    'WarehouseStaff',
    'Supplier',
  ]
  const permissionKeys = [
    'userAccounts',
    'productCatalog',
    'purchaseOrders',
    'branchInventory',
    'stockRequests',
    'stockAdjustments',
    'warehouseTransfers',
    'reportsAudit',
  ]
  const calls: Array<{ url: string; method: string; body: string | null }> = []
  const original = globalThis.fetch
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input),
      method = init.method ?? 'GET'
    calls.push({ url, method, body: typeof init.body === 'string' ? init.body : null })
    const body =
      url === '/api/admin/users/roles'
        ? roleNames.map((name) => ({
            id: `identity-${name}`,
            name,
            displayName: name,
            assignable: name !== 'Admin',
            permissions: permissionKeys.map((key) => ({ key, level: null, revision: 0 })),
          }))
        : []
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }
  try {
    const service = createAdminAccessService({
      mode: 'real',
      accessToken: 'test-only-token',
      user: { id: 'admin-id', username: 'admin', roles: ['Admin'] },
    })
    const snapshot = await service.getSnapshot()
    assert.deepEqual(
      snapshot.roles.map((role) => role.id),
      roleNames,
    )
    assert.equal(snapshot.roles.find((role) => role.id === 'Admin')?.assignable, false)
    assert.ok(
      snapshot.roles.every((role) =>
        role.permissions.every((setting) => setting.level === null && setting.revision === 0),
      ),
    )

    await service.savePermissions(
      'WarehouseManager',
      snapshot.roles.find((role) => role.id === 'WarehouseManager')!.permissions,
    )
    const save = calls.find((call) => call.method === 'PUT')!
    assert.equal(save.url, '/api/admin/users/roles/WarehouseManager/permissions')
    assert.equal(JSON.parse(save.body!).permissions.length, permissionKeys.length)
    assert.ok(calls.every((call) => call.url !== '/api/admin/users/roles/BranchStaff/permissions'))
  } finally {
    globalThis.fetch = original
  }
})

test('Admin route parsing accepts only the known local destinations', () => {
  for (const page of ['dashboard', 'users', 'roles', 'products', 'references'] as const)
    assert.equal(parseAdminPage(adminPageHash(page)), page)
  for (const hash of ['', '#/admin/unknown', '#/purchasing/P01', '#/admin/users?role=Admin'])
    assert.equal(parseAdminPage(hash), 'dashboard')
})

test('access workspace renders the requested users or roles page in Real Mode', async () => {
  const source = await readFile(
    new URL('../src/modules/admin/pages/AdminAccessWorkspace.tsx', import.meta.url),
    'utf8',
  )
  assert.match(
    withoutLayout(source),
    /state\.status==='ready'&&\(page==='users'\?\(<UserAccountsPage/,
  )
  assert.match(withoutLayout(source), /\):\(<RolesPermissionsPage/)
  assert.doesNotMatch(source, /page === 'users' \|\| service\.mode === 'real'/)
})

test('both theme asset sets exist and retain their native Figma SVG dimensions', async () => {
  for (const pair of Object.values(adminAccessAssets))
    for (const asset of Object.values(pair)) {
      const file = new URL(`../public${asset.src}`, import.meta.url)
      assert.ok((await stat(file)).size > 0, asset.src)
      const root = (await readFile(file, 'utf8')).match(/<svg\b[^>]*>/)?.[0]
      assert.ok(root, asset.src)
      assert.equal(Number(root.match(/\bwidth="([\d.]+)"/)?.[1]), asset.width, asset.src)
      assert.equal(Number(root.match(/\bheight="([\d.]+)"/)?.[1]), asset.height, asset.src)
    }
})
