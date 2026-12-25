import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mockAuthService } from '../src/services/mock/authService.ts'
import { realAuthService } from '../src/services/api/authService.ts'
import { AuthServiceError, type User } from '../src/services/auth.ts'
import { demoUsers } from '../src/services/mock/data/demoUsers.ts'

const admin: User = { id: 'fixture-admin', username: 'test-admin', roles: ['Admin'] }
const buyer: User = { id: 'fixture-buyer', username: 'test-buyer', roles: ['PurchasingManager'] }
const token = 'synthetic-test-token'
const expiresAtUtc = '2030-01-01T00:00:00Z'
const originalFetch = globalThis.fetch
const reply = (body: unknown, status = 200) => Response.json(body, { status })

test('Demo Mode covers all seven fixtures without backend calls or bearer tokens', async () => {
  let requests = 0
  globalThis.fetch = async () => {
    requests++
    throw new Error('Network forbidden')
  }
  try {
    assert.equal(new Set(demoUsers.map((user) => user.role)).size, 7)
    for (const { role, username, password } of demoUsers) {
      const session = await mockAuthService.signIn({ mode: 'demo', username, password })
      assert.equal(session.mode, 'demo')
      assert.equal('accessToken' in session, false)
      assert.deepEqual(session.user.roles, [role])
      assert.deepEqual(await mockAuthService.verify(session), session.user)
      await mockAuthService.logout(session)
    }
    await assert.rejects(
      mockAuthService.signIn({ mode: 'demo', username: 'unknown', password: 'wrong' }),
    )
    assert.equal(requests, 0)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Real Admin login verifies the database identity and AdminAccess before returning a session', async () => {
  const calls: { url: string; init?: RequestInit }[] = []
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init })
    if (calls.length === 1) return reply({ accessToken: token, expiresAtUtc, user: admin })
    if (String(url) === '/api/auth/me') return reply(admin)
    if (String(url) === '/api/admin/access') return new Response(null, { status: 204 })
    throw new Error('Unexpected endpoint')
  }
  try {
    const session = await realAuthService.signIn({
      mode: 'real',
      username: ' test-admin ',
      password: 'test-only-input',
    })
    assert.deepEqual(session, { mode: 'real', accessToken: token, expiresAtUtc, user: admin })
    assert.deepEqual(
      calls.map((call) => call.url),
      ['/api/auth/login', '/api/auth/me', '/api/admin/access'],
    )
    assert.equal(calls[0].init?.method, 'POST')
    assert.deepEqual(JSON.parse(calls[0].init?.body as string), {
      username: 'test-admin',
      password: 'test-only-input',
    })
    assert.deepEqual(calls[1].init?.headers, { Authorization: `Bearer ${token}` })
    assert.deepEqual(calls[2].init?.headers, { Authorization: `Bearer ${token}` })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Real non-Admin login uses current identity and does not request Admin access', async () => {
  const calls: string[] = []
  globalThis.fetch = async (url) => {
    calls.push(String(url))
    return calls.length === 1 ? reply({ accessToken: token, expiresAtUtc }) : reply(buyer)
  }
  try {
    const session = await realAuthService.signIn({
      mode: 'real',
      username: 'buyer',
      password: 'test-only-input',
    })
    assert.equal(session.user.roles[0], 'PurchasingManager')
    assert.deepEqual(calls, ['/api/auth/login', '/api/auth/me'])
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Admin role requires successful server AdminAccess and distinguishes a denial', async () => {
  globalThis.fetch = async (url) =>
    String(url) === '/api/auth/login'
      ? reply({ accessToken: token, expiresAtUtc })
      : String(url) === '/api/auth/me'
        ? reply(admin)
        : new Response(null, { status: 403 })
  try {
    await assert.rejects(
      realAuthService.signIn({ mode: 'real', username: 'admin', password: 'test-only-input' }),
      (error) =>
        error instanceof AuthServiceError &&
        error.kind === 'authorization' &&
        /Admin access/.test(error.message),
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Invalid credentials, rejected identity, and unavailable services fail closed', async () => {
  const request = { mode: 'real' as const, username: 'fixture', password: 'test-only-input' }
  try {
    globalThis.fetch = async () => reply({ message: 'Invalid username or password.' }, 401)
    await assert.rejects(realAuthService.signIn(request), /Invalid username or password/)

    globalThis.fetch = async (url) =>
      String(url) === '/api/auth/login'
        ? reply({ accessToken: token, expiresAtUtc })
        : new Response(null, { status: 401 })
    await assert.rejects(
      realAuthService.signIn(request),
      (error) => error instanceof AuthServiceError && error.kind === 'authentication',
    )

    globalThis.fetch = async (url) =>
      String(url) === '/api/auth/login'
        ? reply({ accessToken: token, expiresAtUtc })
        : reply({ id: 1, roles: 'Admin' })
    await assert.rejects(realAuthService.signIn(request), /identity response was invalid/)

    globalThis.fetch = async () => reply({ accessToken: token })
    await assert.rejects(realAuthService.signIn(request), /valid session expiration/)

    globalThis.fetch = async () => {
      throw new Error('offline')
    }
    await assert.rejects(realAuthService.signIn(request), /Unable to reach the sign-in service/)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Revalidation detects expired, revoked, and role-changed Admin sessions', async () => {
  const session = { mode: 'real' as const, accessToken: token, user: admin }
  try {
    globalThis.fetch = async () => new Response(null, { status: 401 })
    assert.equal(await realAuthService.verify(session), null)

    globalThis.fetch = async () =>
      reply({ id: admin.id, username: admin.username, roles: ['PurchasingManager'] })
    await assert.rejects(
      realAuthService.verify(session),
      (error) => error instanceof AuthServiceError && error.kind === 'authorization',
    )

    globalThis.fetch = async (url) =>
      String(url) === '/api/auth/me' ? reply(admin) : new Response(null, { status: 403 })
    await assert.rejects(
      realAuthService.verify(session),
      (error) => error instanceof AuthServiceError && error.kind === 'authorization',
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Logout calls the revocation endpoint with the bearer token and reports uncertain revocation', async () => {
  const calls: { url: string; init?: RequestInit }[] = []
  const session = { mode: 'real' as const, accessToken: token, user: admin }
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init })
    return new Response(null, { status: 204 })
  }
  try {
    await realAuthService.logout(session)
    assert.deepEqual(
      calls.map((call) => call.url),
      ['/api/auth/logout'],
    )
    assert.equal(calls[0].init?.method, 'POST')
    assert.deepEqual(calls[0].init?.headers, { Authorization: `Bearer ${token}` })

    globalThis.fetch = async () => {
      throw new Error('offline')
    }
    await assert.rejects(realAuthService.logout(session), /server could not confirm revocation/)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Admin restoration uses the HttpOnly cookie then revalidates identity and AdminAccess', async () => {
  const calls: { url: string; init?: RequestInit }[] = []
  const controller = new AbortController()
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init })
    if (String(url) === '/api/auth/admin-session')
      return reply({ accessToken: token, expiresAtUtc, user: admin })
    if (String(url) === '/api/auth/me') return reply(admin)
    if (String(url) === '/api/admin/access') return new Response(null, { status: 204 })
    throw new Error('Unexpected endpoint')
  }
  try {
    const session = await realAuthService.restoreAdminSession(admin.username, controller.signal)
    assert.deepEqual(session, { mode: 'real', accessToken: token, expiresAtUtc, user: admin })
    assert.deepEqual(
      calls.map((call) => call.url),
      ['/api/auth/admin-session', '/api/auth/me', '/api/admin/access'],
    )
    assert.equal(calls[0].init?.method, 'POST')
    assert.equal(calls[0].init?.credentials, 'same-origin')
    assert.equal(calls[0].init?.signal, controller.signal)
    assert.deepEqual(calls[0].init?.headers, { 'X-Aurevix-Restore': '1' })
    assert.deepEqual(calls[1].init?.headers, { Authorization: `Bearer ${token}` })
    assert.deepEqual(calls[2].init?.headers, { Authorization: `Bearer ${token}` })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Admin restoration rejects missing, revoked, wrong-user and non-Admin sessions', async () => {
  const controller = new AbortController()
  try {
    globalThis.fetch = async () => new Response(null, { status: 401 })
    assert.equal(await realAuthService.restoreAdminSession(admin.username, controller.signal), null)

    globalThis.fetch = async () => new Response(null, { status: 403 })
    await assert.rejects(
      realAuthService.restoreAdminSession(admin.username, controller.signal),
      (error) => error instanceof AuthServiceError && error.kind === 'authorization',
    )

    globalThis.fetch = async (url) =>
      String(url) === '/api/auth/admin-session'
        ? reply({ accessToken: token, expiresAtUtc })
        : String(url) === '/api/auth/me'
          ? reply(buyer)
          : new Response(null, { status: 204 })
    await assert.rejects(
      realAuthService.restoreAdminSession(admin.username, controller.signal),
      (error) => error instanceof AuthServiceError && error.kind === 'authorization',
    )

    globalThis.fetch = async () => {
      throw new Error('offline')
    }
    await assert.rejects(
      realAuthService.restoreAdminSession(admin.username, controller.signal),
      (error) => error instanceof AuthServiceError && error.kind === 'service',
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Demo session restoration never calls the Real Mode backend', async () => {
  let requests = 0
  const controller = new AbortController()
  globalThis.fetch = async () => {
    requests++
    throw new Error('Network forbidden')
  }
  try {
    assert.equal(await mockAuthService.restoreAdminSession('demo-admin', controller.signal), null)
    assert.equal(requests, 0)
  } finally {
    globalThis.fetch = originalFetch
  }
})
