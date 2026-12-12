import assert from 'node:assert/strict'
import { test } from 'node:test'
import { branchApi, SessionExpired } from '../src/modules/branch/real/branchApi.ts'
import type { RealSession } from '../src/services/auth.ts'

const session: RealSession = {
  mode: 'real',
  accessToken: 'test-session',
  user: { id: '1', username: 'test-user', roles: ['BranchStaff'] },
}
test('branch mutations send only the caller payload and authenticated session', async (t) => {
  let init: RequestInit | undefined
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(url, '/api/branch/stock')
    init = options
    return new Response(null, { status: 204 })
  })
  const payload = { skuId: 'item', quantity: 4, expectedVersion: null, reason: 'Count' }
  await branchApi(session, 'stock', 'PUT', payload)
  assert.equal(init?.method, 'PUT')
  assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer test-session')
  assert.deepEqual(JSON.parse(String(init?.body)), payload)
})
test('expired and forbidden sessions never return demo inventory', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 401 }))
  await assert.rejects(branchApi(session, 'workspace'), SessionExpired)
  mock.mock.mockImplementation(async () => new Response(null, { status: 403 }))
  await assert.rejects(branchApi(session, 'workspace'), /branch assignment/)
})
