import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { tsImport } from 'tsx/esm/api'
import { registerSsrHooks } from './ssr-load-hook.ts'
import { realAuthService, readLoginSession } from '../src/services/api/authService.ts'
import type { RealSession } from '../src/services/auth.ts'
import {
  createAccountSecurityService,
  resetSuccess,
  recoveryHelp,
  unavailableEmail,
} from '../src/services/passwordRecoveryService.ts'
import { createAdminAccessService } from '../src/modules/admin/services/adminAccessService.ts'
import { passwordRules, passwordConfirmationError } from '../src/shared/auth/passwordPolicy.ts'

const security = createAccountSecurityService('real')
const setup: RealSession = {
  mode: 'real',
  setupStep: 'password',
  accessToken: 'setup',
  expiresAtUtc: '2031-01-01T00:00:00Z',
  user: { id: 'self', username: 'test', roles: [] },
}
const emailStep: RealSession = {
  ...setup,
  accessToken: 'pending',
  setupStep: 'email',
  maskedEmail: 'a***@example.test',
}
const email = 'account@example.test'
const password = crypto.randomUUID() + 'A!a2'
const pair = { newPassword: password, confirmPassword: password }
const code = '012345'

for (const role of [
  'Admin',
  'BranchManager',
  'BranchStaff',
  'WarehouseManager',
  'WarehouseStaff',
  'PurchasingManager',
  'Supplier',
]) {
  test(`${role} does not reach normal session validation until both steps complete`, async (t) => {
    const paths: string[] = []
    t.mock.method(globalThis, 'fetch', async (path: string, init: RequestInit) => {
      paths.push(path)
      const auth = new Headers(init.headers).get('Authorization')
      switch (path) {
        case '/api/auth/login':
          return Response.json(setup)
        case '/api/auth/setup/password':
          assert.equal(auth, 'Bearer setup')
          assert.deepEqual(JSON.parse(String(init.body)), { currentPassword: 'temporary', ...pair })
          return Response.json(emailStep)
        case '/api/auth/email-verification/send':
          assert.equal(auth, 'Bearer pending')
          assert.deepEqual(JSON.parse(String(init.body)), { email })
          return Response.json({ resendCooldownSeconds: 60 })
        case '/api/auth/email-verification/verify':
          assert.equal(auth, 'Bearer pending')
          assert.deepEqual(JSON.parse(String(init.body)), { email, code })
          return Response.json({ accessToken: 'full', expiresAtUtc: setup.expiresAtUtc })
        case '/api/auth/me':
          assert.equal(auth, 'Bearer full')
          return Response.json({ ...setup.user, roles: [role] })
        case '/api/admin/access':
          assert.equal(role, 'Admin')
          return new Response(null, { status: 204 })
        default:
          throw new Error('Unexpected request')
      }
    })
    const first = await realAuthService.signIn({
      mode: 'real',
      username: 'test',
      password: 'temporary',
    })
    assert.equal(first.mode, 'real')
    assert.equal(first.setupStep, 'password')
    const pending = await security.changeTemporary(first, { ...pair, currentPassword: 'temporary' })
    assert.equal(pending.maskedEmail, emailStep.maskedEmail)
    assert.equal(await security.request(email, pending), 60)
    assert.deepEqual(paths, [
      '/api/auth/login',
      '/api/auth/setup/password',
      '/api/auth/email-verification/send',
    ])
    const complete = await security.verify(pending, { email, code })
    assert.deepEqual(complete.user.roles, [role])
    assert.equal(complete.setupStep, undefined)
    assert.equal(paths.at(-1), role === 'Admin' ? '/api/admin/access' : '/api/auth/me')
  })
}

test('malformed setup states and role-bearing setup replies fail closed', async () => {
  await assert.rejects(readLoginSession({ ...setup, setupStep: 'unknown' }), /Invalid setup/)
  await assert.rejects(
    readLoginSession({ ...setup, user: { ...setup.user, roles: ['Admin'] } }),
    /Invalid setup/,
  )
  assert.equal(
    passwordRules.every((rule) => rule.test(password)),
    true,
  )
  assert.equal(
    passwordRules.every((rule) => rule.test('weak')),
    false,
  )
  assert.ok(passwordConfirmationError(password, 'different'))
})

test('recovery sends one combined request without tickets, login or private error details', async (t) => {
  const requests: string[] = []
  t.mock.method(globalThis, 'fetch', async (path: string, init: RequestInit) => {
    requests.push(path)
    assert.equal(new Headers(init.headers).has('Authorization'), false)
    const body = JSON.parse(String(init.body))
    if (body.email === 'failure')
      return Response.json({ message: 'Internal private details' }, { status: 500 })
    if (path.endsWith('/request')) return Response.json({ resendCooldownSeconds: 60 })
    assert.deepEqual(body, { ...pair, code, email })
    return Response.json({ message: resetSuccess })
  })
  await security.request(email)
  await security.reset({ email, code, ...pair })
  assert.deepEqual(requests, [
    '/api/auth/forgot-password/request',
    '/api/auth/forgot-password/reset',
  ])
  assert.equal(await security.request('unverified@example.test'), 60)
  assert.equal(await security.request('unknown@example.test'), 60)
  await assert.rejects(security.request('failure'), /Unable to complete this step/)
})

test('Demo mode cannot send, verify, change Identity passwords or recover them', async (t) => {
  const network = t.mock.method(globalThis, 'fetch', () => {
    throw new Error('unexpected request')
  })
  const demo = createAccountSecurityService('demo')
  await assert.rejects(demo.request(email), /Demo mode/)
  await assert.rejects(demo.request(email, emailStep), /Demo mode/)
  await assert.rejects(
    demo.changeTemporary(setup, { currentPassword: 'temporary', ...pair }),
    /Demo mode/,
  )
  await assert.rejects(demo.verify(emailStep, { email, code }), /Demo mode/)
  await assert.rejects(demo.reset({ email, code, ...pair }), /Demo mode/)
  assert.equal(network.mock.callCount(), 0)
})

test('Admin provisioning uses the authenticated API and live branch IDs', async (t) => {
  const service = createAdminAccessService({
    mode: 'real',
    accessToken: 'admin',
    user: { ...setup.user, roles: ['Admin'] },
  })
  t.mock.method(globalThis, 'fetch', async (path: string, init: RequestInit) => {
    assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer admin')
    if (path.endsWith('/locations'))
      return Response.json([{ type: 'Branch', id: 'live', name: 'Branch', status: 'Active' }])
    if (!init.body) return Response.json([])
    assert.equal(path, '/api/admin/users')
    const body = JSON.parse(String(init.body))
    assert.deepEqual(body, {
      fullName: 'User',
      username: 'test',
      workEmail: email,
      phoneNumber: null,
      role: 'BranchStaff',
      locationId: 'live',
      temporaryPassword: password,
      confirmTemporaryPassword: password,
      accountStatus: 'Active',
    })
    return Response.json({ ...body, id: 'new', emailVerified: false })
  })
  const snapshot = await service.getSnapshot()
  assert.deepEqual(
    snapshot.locations.map((l) => l.id),
    ['live', 'unassigned'],
  )
  assert.equal(snapshot.accounts.length, 0)
  const account = await service.inviteUser({
    name: 'User',
    username: 'test',
    email,
    roleId: 'BranchStaff',
    locationId: 'live',
    temporaryPassword: password,
    confirmTemporaryPassword: password,
  })
  assert.equal(account.emailVerified, false)
  assert.equal(account.locationId, 'live')
})

test('shared setup, recovery and Demo pages expose accessible controls and no tokens', async (t) => {
  const hooks = registerSsrHooks()
  t.after(() => hooks.deregister())
  const options = { parentURL: import.meta.url, tsconfig: './tsconfig.app.json' }
  const { default: Page } = await tsImport('../src/shared/auth/AccountSecurityPage.tsx', options)
  const { OtpInput } = await tsImport('../src/shared/auth/PasswordFields.tsx', options)
  const render = (session?: RealSession, service = security) =>
    renderToStaticMarkup(
      createElement(Page, {
        session,
        service,
        theme: 'dark',
        onSession() {},
        onBack() {},
        onThemeChange() {},
      }),
    )
  const first = render(setup)
  assert.match(first, /Current temporary password/)
  assert.match(first, /Confirm new password/)
  assert.equal((first.match(/aria-label="Show /g) ?? []).length, 3)
  assert.match(first, /Password requirements/)
  assert.match(first, /aria-label="Password strength"/)
  assert.match(render(emailStep), /a\*\*\*@example.test/)
  assert.match(render({ ...emailStep, maskedEmail: undefined }), new RegExp(unavailableEmail))
  assert.match(render(), /Registered email address/)
  assert.ok(render().includes(recoveryHelp))
  assert.doesNotMatch(
    render(undefined, createAccountSecurityService('demo')),
    /<input|Send verification code/,
  )
  assert.match(
    renderToStaticMarkup(createElement(OtpInput, { value: code, onChange() {} })),
    /autoComplete="one-time-code"/i,
  )
})
