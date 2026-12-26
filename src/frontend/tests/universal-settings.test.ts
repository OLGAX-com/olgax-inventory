import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  loadSettingsAccount,
  settingsFields,
} from '../src/modules/shared/settings/useSettingsAccount.ts'
import type { RealSession } from '../src/services/auth.ts'
import type { SharedSettingsAdapter } from '../src/modules/shared/settings/types.ts'

const session: RealSession = {
  mode: 'real',
  accessToken: 'test-session',
  user: { id: 'caller', username: 'example', roles: ['Admin'] },
}
const profile = { ...session.user, email: 'Mixed.Case@Example.test', fullName: 'Test User' }

for (const role of [
  'Admin',
  'BranchManager',
  'BranchStaff',
  'WarehouseManager',
  'WarehouseStaff',
  'Supplier',
  'PurchasingManager',
]) {
  test(role + ' uses the signed-in identity and only grants supported edits', async (t) => {
    const actor = { ...session, user: { ...session.user, roles: [role] } }
    const signal = new AbortController().signal
    t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
      assert.equal(url, '/api/auth/me/settings')
      assert.equal(options.cache, 'no-store')
      assert.equal(options.signal, signal)
      assert.equal(new Headers(options.headers).get('Authorization'), 'Bearer test-session')
      return Response.json({ ...profile, ...actor.user })
    })
    const account = await loadSettingsAccount(actor, signal)
    const editable = role !== 'PurchasingManager'
    const key = role === 'Admin' ? 'fullName' : 'name'
    const adapter: SharedSettingsAdapter = {
      account: [
        { key, label: 'Display name', value: 'Stale' },
        { key: 'email', label: 'Email', value: 'Stale' },
        { key: 'role', label: 'Role', value: 'Stale' },
        { key: 'username', label: 'Username', value: 'Stale' },
      ],
      onSaveAccount: editable ? () => {} : undefined,
    }
    const fields = settingsFields(adapter, account)
    assert.deepEqual(
      fields.map((field) => field.label),
      ['Full name', 'Username', 'Email address', 'Account role'],
    )
    assert.deepEqual(
      fields.map((field) => field.value),
      [profile.fullName, profile.username, profile.email, role.replace(/([a-z])([A-Z])/g, '$1 $2')],
    )
    assert.deepEqual(
      fields.filter((field) => !field.readOnly).map((field) => field.key),
      editable ? [key] : [],
    )
  })
}

test('profile loading rejects a mismatched user, stale role, malformed reply and expired session', async (t) => {
  const signal = new AbortController().signal
  const replies = [
    Response.json({ ...profile, id: 'other' }),
    Response.json({ ...profile, username: 'other' }),
    Response.json({ ...profile, roles: ['Supplier'] }),
    Response.json({ ...profile, email: 7 }),
    new Response(null, { status: 401 }),
    new Response(null, { status: 503 }),
  ]
  const request = t.mock.method(globalThis, 'fetch', async () => replies.shift())
  await assert.rejects(loadSettingsAccount({ ...session, setupStep: 'email' }, signal))
  assert.equal(request.mock.callCount(), 0)
  for (let index = 0; index < 4; index++)
    await assert.rejects(loadSettingsAccount(session, signal), /does not match/)
  await assert.rejects(loadSettingsAccount(session, signal), { kind: 'authentication' })
  await assert.rejects(loadSettingsAccount(session, signal), /Could not load/)
})

test('controlled Admin drafts and authorized contact fields survive profile loading', () => {
  const fields = settingsFields(
    {
      account: [
        { key: 'fullName', label: 'Full name', value: 'Pending edit' },
        { key: 'phone', label: 'Phone', value: '123' },
      ],
      onChangeAccount: () => {},
      onSaveAccount: () => {},
    },
    profile,
  )
  assert.equal(fields[0].value, 'Pending edit')
  assert.equal(fields[4].value, '123')
})
