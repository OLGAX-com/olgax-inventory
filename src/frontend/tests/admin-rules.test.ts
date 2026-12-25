import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { tsImport } from 'tsx/esm/api'
import { registerSsrHooks } from './ssr-load-hook.ts'
import { createAdminAccessService } from '../src/modules/admin/services/adminAccessService.ts'
import { createAdminApi } from '../src/modules/admin/services/adminApi.ts'
import { createAdminProductService } from '../src/modules/admin/services/adminProductService.ts'
import { createAdminSettingsService } from '../src/modules/admin/services/adminSettingsService.ts'
import type { AuditEvent } from '../src/modules/admin/types/auditTypes.ts'
import type { AccessSnapshot, AccountInput } from '../src/modules/admin/types/accessTypes.ts'
import {
  assignableLocations,
  generateTemporaryPassword,
  isLocationAllowed,
  validateRealAccount,
} from '../src/modules/admin/utils/accountRules.ts'
import { AuthServiceError, type RealSession, type Session } from '../src/services/auth.ts'
import { passwordRules } from '../src/shared/auth/passwordPolicy.ts'

const importComponents = (file: string) =>
  tsImport(`../src/modules/admin/components/${file}`, {
    parentURL: import.meta.url,
    tsconfig: './tsconfig.app.json',
  })

const session: RealSession = {
  mode: 'real',
  accessToken: 'test-only-token',
  user: { id: 'admin-1', username: 'admin', roles: ['Admin'] },
}
const originalFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = originalFetch
})
const answer = (status: number, body: unknown = null) => {
  globalThis.fetch = async () =>
    new Response(status === 204 ? null : JSON.stringify(body), { status })
}

test('an Admin request reports session, permission, API and network problems clearly', async () => {
  const rejected: Session[] = []
  const api = createAdminApi(session, {
    name: 'Product Catalog',
    failure: 'The product could not be saved. Try again.',
    onSessionRejected: (expired) => rejected.push(expired),
  })
  answer(401)
  await assert.rejects(api('/x'), { kind: 'authentication' })
  assert.deepEqual(rejected, [session])
  answer(403)
  await assert.rejects(api('/x'), { kind: 'authorization' })
  answer(409, { message: 'This code is already in use.' })
  await assert.rejects(api('/x'), { message: 'This code is already in use.' })
  answer(500, { detail: 'Npgsql stack trace' })
  await assert.rejects(api('/x'), { message: 'The product could not be saved. Try again.' })
  globalThis.fetch = async () => {
    throw new TypeError('Failed to fetch')
  }
  await assert.rejects(api('/x'), /Product Catalog could not reach the service/)
  await assert.rejects(createAdminApi(null, { name: 'x', failure: 'x' })('/x'), /REAL mode/)
  assert.equal(rejected.length, 1)
})

test('an expired session on the accounts page ends the session and API reasons are kept', async () => {
  let ended = 0
  const service = createAdminAccessService(session, () => ended++)
  answer(401)
  await assert.rejects(service.getSnapshot(), (error) => error instanceof AuthServiceError)
  assert.ok(ended > 0)
  answer(409, { message: 'This username is already in use.' })
  await assert.rejects(service.updateUser('u1', account()), {
    message: 'This username is already in use.',
  })
})

test('saving the Admin profile keeps the username on the page', async () => {
  answer(204)
  const saved = await createAdminSettingsService(session, 'light').saveSettings({
    profile: { fullName: ' New Name ', username: 'admin', email: 'a@b.test', phone: '' },
    notifications: { lowStock: false, purchaseOrders: false, userRoles: false, email: false },
    appearance: 'light',
  })
  assert.equal(saved.profile.fullName, 'New Name')
  assert.equal(saved.profile.username, 'admin')
})

const data: AccessSnapshot = {
  accounts: [],
  roles: [{ id: 'BranchStaff' }, { id: 'Supplier' }].map((role) => ({
    ...role,
    name: role.id,
    description: '',
    scope: null,
    icon: 'rolePeople' as const,
    permissions: [],
    origin: 'local' as const,
  })),
  locations: [
    { id: 'b1', name: 'Branch 1', type: 'Branch', internal: true, active: true },
    { id: 'b2', name: 'Closed', type: 'Branch', internal: true, active: false },
    { id: 'w1', name: 'Warehouse 1', type: 'Warehouse', internal: true, active: true },
    { id: 's1', name: 'Storage 1', type: 'Storage', internal: true, active: true },
    { id: 'unassigned', name: 'None', type: 'Unassigned', internal: true, active: true },
  ],
}
const account = (changes: Partial<AccountInput> = {}): AccountInput => ({
  name: 'Test User',
  username: 'test.user',
  email: 'user@example.test',
  phoneNumber: '',
  roleId: 'BranchStaff',
  locationId: 'b1',
  temporaryPassword: 'Aa1!aaaa',
  confirmTemporaryPassword: 'Aa1!aaaa',
  accountStatus: 'Active',
  ...changes,
})

test('each role can use only active locations of its own type', () => {
  const ids = (role: string) => assignableLocations(data, role).map((location) => location.id)
  assert.deepEqual(ids('BranchManager'), ['b1'])
  assert.deepEqual(ids('WarehouseStaff'), ['w1', 's1'])
  assert.deepEqual(ids('Supplier'), [])
  assert.equal(isLocationAllowed('BranchStaff', data.locations[2]), false)
})

test('a new account is checked with the same rules as the API', () => {
  const check = (changes: Partial<AccountInput>) =>
    validateRealAccount(account(changes), data, { isNew: true })
  assert.deepEqual(check({}), {})
  assert.deepEqual(check({ locationId: 'unassigned' }), {})
  assert.match(check({ locationId: 'w1' }).locationId, /active branch/)
  assert.match(check({ roleId: 'Supplier' }).locationId, /cannot be assigned/)
  assert.match(check({ roleId: '' }).roleId, /Select a role/)
  assert.ok(check({ username: 'ab' }).username)
  assert.ok(check({ phoneNumber: 'call me' }).phoneNumber)
  assert.ok(
    check({ temporaryPassword: 'weak', confirmTemporaryPassword: 'weak' }).temporaryPassword,
  )
  assert.ok(check({ confirmTemporaryPassword: 'other' }).confirmTemporaryPassword)
  assert.deepEqual(
    validateRealAccount(account({ username: '', temporaryPassword: '' }), data, { isNew: false }),
    {},
  )
})

test('a generated temporary password follows the password rules', () => {
  const password = generateTemporaryPassword()
  assert.ok(passwordRules.every((rule) => rule.test(password)))
  assert.notEqual(password, generateTemporaryPassword())
})

test('audit details name the fields that really changed', async (t) => {
  const css = registerSsrHooks()
  t.after(() => css.deregister())
  const { AuditRecordDetails } = await importComponents('AuditRecordDetails.tsx')
  const event: AuditEvent = {
    id: 'e1',
    title: 'Account updated',
    action: 'AdminUserUpdated',
    type: 'accounts',
    actor: 'Admin',
    actorRole: 'Admin',
    entity: 'User',
    recordId: 'u1',
    timestamp: '2026-12-01T08:00:00Z',
    comparison: null,
    outcome: 'succeeded',
  }
  const html = renderToStaticMarkup(
    createElement(AuditRecordDetails, {
      event,
      demo: false,
      loading: false,
      changedFields: ['fullName', 'email', 'role', 'phoneNumber'],
      onRetry: () => {},
    }),
  )
  assert.match(html, /Full name, Email, Role, Phone number/)
})

test('Real Mode reference dialogs do not call live changes a demo', async (t) => {
  const css = registerSsrHooks()
  t.after(() => css.deregister())
  const { ReferenceActions, ReferenceDetails, ReferenceStatusDialog } =
    await importComponents('ReferenceDialogs.tsx')
  const record = {
    id: 'c1',
    name: 'Food',
    code: 'FOOD',
    description: '',
    status: 'Active' as const,
  }
  const catalog = { products: [], categories: [record], brands: [], suppliers: [], units: [] }
  const common = { kind: 'categories' as const, record, onClose: () => {} }
  const service = createAdminProductService(session)
  const html = renderToStaticMarkup(
    createElement(
      'div',
      null,
      createElement(ReferenceActions, { ...common, demo: false, position: {}, onChoose: () => {} }),
      createElement(ReferenceDetails, { ...common, demo: false, data: catalog, usageOnly: false }),
      createElement(ReferenceStatusDialog, {
        ...common,
        data: catalog,
        service,
        onSaved: async () => {},
      }),
    ),
  )
  assert.doesNotMatch(html, /demo|fictional|memory/i)
})
