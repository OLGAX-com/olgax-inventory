import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mockAuthService } from '../src/services/mock/authService.ts'
import { realAuthService } from '../src/services/api/authService.ts'
import { demoUsers } from '../src/services/mock/data/demoUsers.ts'

test('all seven demo roles work with network access forbidden and no JWT', async () => {
  const original = globalThis.fetch
  let requests = 0
  globalThis.fetch = async () => { requests++; throw new Error('Network forbidden') }
  try {
    assert.equal(new Set(demoUsers.map(user => user.role)).size, 7)
    for (const { role, username, password } of demoUsers) {
      const session = await mockAuthService.signIn({ mode: 'demo', username, password })
      assert.equal(session.mode, 'demo')
      assert.equal('accessToken' in session, false)
      assert.deepEqual(session.user.roles, [role])
      assert.deepEqual(await mockAuthService.verify(session), session.user)
    }
    await assert.rejects(mockAuthService.signIn({ mode: 'demo', username: 'unknown', password: 'wrong' }))
    await assert.rejects(mockAuthService.signIn({ mode: 'real', username: '', password: '' }))
    for (const { username, password } of demoUsers) {
      await assert.rejects(mockAuthService.signIn({ mode: 'demo', username, password: 'wrong' }), /Invalid demo/)
      await assert.rejects(mockAuthService.signIn({ mode: 'demo', username, password: '' }), /Invalid demo/)
      await assert.rejects(mockAuthService.signIn({ mode: 'demo', username: '', password }), /Invalid demo/)
      const session = await mockAuthService.signIn({ mode: 'demo', username: ` ${username} `, password })
      assert.equal(session.user.username, username)
    }
    assert.equal(requests, 0)
  } finally { globalThis.fetch = original }
})

test('real login preserves endpoints, trimmed username, and bearer verification', async () => {
  const original = globalThis.fetch
  const calls: { url: string; init?: RequestInit }[] = []
  const user = { id: 'fixture', username: 'test-user', roles: ['Admin'] }
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init })
    return Response.json(calls.length === 1 ? { accessToken: 'test-only-token' } : user)
  }
  try {
    const session = await realAuthService.signIn({ mode: 'real', username: ' test-user ', password: 'test-only-input' })
    assert.equal(session.mode, 'real')
    assert.deepEqual(await realAuthService.verify(session), user)
    assert.deepEqual(calls.map(call => call.url), ['/api/auth/login', '/api/auth/me', '/api/auth/me'])
    assert.equal(calls[0].init?.method, 'POST')
    assert.deepEqual(JSON.parse(calls[0].init?.body as string), { username: 'test-user', password: 'test-only-input' })
    assert.deepEqual(calls[1].init?.headers, { Authorization: 'Bearer test-only-token' })
    globalThis.fetch = async () => new Response(null, { status: 401 })
    assert.equal(await realAuthService.verify(session), null)
  } finally { globalThis.fetch = original }
})

test('real service preserves rejected login and missing-token errors', async () => {
  const original = globalThis.fetch
  const request = { mode: 'real' as const, username: 'fixture', password: 'test-only-input' }
  try {
    globalThis.fetch = async () => Response.json({ message: 'Rejected' }, { status: 401 })
    await assert.rejects(realAuthService.signIn(request), /Rejected/)
    globalThis.fetch = async () => Response.json({})
    await assert.rejects(realAuthService.signIn(request), /did not contain an access token/)
    await assert.rejects(realAuthService.signIn({ mode: 'demo', username: 'demo.nethmi', password: 'wrong' }))
  } finally { globalThis.fetch = original }
})
