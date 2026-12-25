import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import {
  forgetUser,
  readSavedUser,
  rememberUser,
  restoreSavedUser,
} from '../src/app/savedSession.ts'
import type { Session } from '../src/services/auth.ts'

const values = new Map<string, string>()
Object.defineProperty(globalThis, 'sessionStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  },
})

const realFetch = globalThis.fetch
beforeEach(() => {
  values.clear()
  globalThis.fetch = realFetch
})

const session = (...roles: string[]): Session => ({
  mode: 'real',
  accessToken: 'synthetic-test-only-token',
  user: { id: 'user-1', username: 'sample-user', roles },
})

const reply = (status: number, body: unknown = {}) => {
  globalThis.fetch = (async () =>
    new Response(JSON.stringify(body), { status })) as typeof globalThis.fetch
}

const restore = async () => {
  const saved = readSavedUser()
  assert.ok(saved)
  return restoreSavedUser(saved, new AbortController().signal)
}

test('each role is remembered under one key and stores only the username', () => {
  const expected = [
    ['Admin', 'aurevix-admin-user'],
    ['BranchManager', 'aurevix-branch-user'],
    ['BranchStaff', 'aurevix-branch-user'],
    ['WarehouseManager', 'aurevix-warehouse-user'],
    ['WarehouseStaff', 'aurevix-warehouse-user'],
    ['Supplier', 'aurevix-supplier-user'],
    ['PurchasingManager', 'aurevix-purchasing-user'],
  ]
  for (const [role, key] of expected) {
    rememberUser(session(role))
    assert.deepEqual([...values], [[key, 'sample-user']], role)
  }
  forgetUser()
  assert.equal(readSavedUser(), null)
})

test('an account with several roles is remembered only when one of them is Admin', () => {
  rememberUser(session('Supplier', 'BranchStaff'))
  assert.equal(readSavedUser(), null)
  rememberUser(session('Supplier', 'Admin'))
  assert.equal(readSavedUser()?.key, 'aurevix-admin-user')
})

test('demo sessions and unfinished account setup are not remembered', () => {
  rememberUser({ mode: 'demo', user: session('Supplier').user })
  assert.equal(readSavedUser(), null)
  rememberUser({ ...session('Supplier'), setupStep: 'email' } as Session)
  assert.equal(readSavedUser(), null)
})

test('a saved user is restored from the matching endpoint', async () => {
  rememberUser(session('WarehouseStaff'))
  let url = ''
  globalThis.fetch = (async (input: string) => {
    url = input
    return Response.json({ accessToken: 'new-token', user: session('WarehouseStaff').user })
  }) as unknown as typeof globalThis.fetch
  const result = await restore()
  assert.equal(url, '/api/auth/warehouse-session')
  assert.ok(result.session && 'accessToken' in result.session)
  assert.equal(result.session.accessToken, 'new-token')
})

test('an expired saved session is forgotten and explained', async () => {
  rememberUser(session('Supplier'))
  reply(401)
  assert.deepEqual(await restore(), {
    expired: true,
    notice: 'Your session expired. Please sign in again.',
  })
})

test('a different account in the cookie is never opened', async () => {
  rememberUser(session('Supplier'))
  reply(200, {
    accessToken: 'new-token',
    user: { ...session('Supplier').user, username: 'other-user' },
  })
  assert.deepEqual(await restore(), {})
})

test('a network failure gives a readable notice and keeps the saved user', async () => {
  rememberUser(session('BranchManager'))
  globalThis.fetch = async () => {
    throw new TypeError('Failed to fetch')
  }
  assert.deepEqual(await restore(), {
    notice: 'Unable to restore your session right now. Please sign in again.',
  })
})
