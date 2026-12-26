import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { tsImport } from 'tsx/esm/api'
import type { RealSession } from '../src/services/auth.ts'
import { createAccountSecurityService } from '../src/services/passwordRecoveryService.ts'
import { registerSsrHooks } from './ssr-load-hook.ts'

const session: RealSession = {
  mode: 'real',
  accessToken: 'original',
  user: { id: 'self', username: 'existing', roles: ['BranchManager'] },
}
const security = createAccountSecurityService('real')
const initial = {
  maskedEmail: 'e***@example.test',
  emailConfirmed: false,
  codePending: false,
  resendCooldownSeconds: 0,
  emailRegistered: true,
  verifiedEmail: null,
}
const pending = { ...initial, codePending: true, resendCooldownSeconds: 35 }
const verified = { ...initial, emailConfirmed: true, verifiedEmail: 'account@example.test' }
const renewed = { accessToken: 'replacement', expiresAtUtc: '2031-01-01T00:00:00Z' }
const endpoint = '/api/auth/email-verification/me'
const options = { parentURL: import.meta.url, tsconfig: './tsconfig.app.json' }
const noop = () => undefined

test('Settings submits no account or address and adopts a validated same-user session', async (t) => {
  const signal = new AbortController().signal
  const requests: string[] = []
  const replacements: RealSession[] = []
  t.mock.method(globalThis, 'fetch', async (path: string, init: RequestInit) => {
    requests.push(path)
    const auth = new Headers(init.headers).get('Authorization')
    if (path === '/api/auth/me') {
      assert.equal(auth, 'Bearer replacement')
      assert.equal(replacements.length, 0)
      return Response.json(session.user)
    }
    if (path === endpoint && auth === 'Bearer replacement') return Response.json(verified)
    assert.equal(auth, 'Bearer original')
    assert.equal(init.cache, 'no-store')
    if (path === endpoint) {
      assert.equal(init.signal, signal)
      assert.equal(init.method, 'GET')
      assert.equal(init.body, undefined)
      return Response.json(pending)
    }
    assert.equal(init.method, 'POST')
    if (path === endpoint + '/send') {
      assert.deepEqual(JSON.parse(String(init.body)), {})
      return Response.json({ resendCooldownSeconds: 60, maskedEmail: initial.maskedEmail })
    }
    assert.deepEqual(JSON.parse(String(init.body)), { code: '012345' })
    return Response.json(renewed)
  })
  const adapter = security.forSettings(session, (next) => replacements.push(next), assert.fail)!
  assert.deepEqual(await adapter.status(signal), pending)
  assert.deepEqual(await adapter.send(), {
    maskedEmail: initial.maskedEmail,
    resendCooldownSeconds: 60,
  })
  for (const code of ['12345', '12a456', '1234567', ' 12345'])
    await assert.rejects(adapter.verify(code), /six digits/)
  assert.deepEqual(await adapter.verify('012345'), verified)
  assert.deepEqual(requests, [
    endpoint,
    endpoint + '/send',
    endpoint + '/verify',
    '/api/auth/me',
    endpoint,
  ])
  assert.equal(replacements.length, 1)
  assert.equal(replacements[0].accessToken, renewed.accessToken)
})

test('existing accounts without email can register an address and verify only that address', async (t) => {
  const requests: { path: string; body?: unknown }[] = []
  const replacements: RealSession[] = []
  t.mock.method(globalThis, 'fetch', async (path: string, init: RequestInit = {}) => {
    const body = init.body ? JSON.parse(String(init.body)) : undefined
    requests.push({ path, body })
    if (
      path === endpoint &&
      new Headers(init.headers).get('Authorization') === 'Bearer replacement'
    ) {
      return Response.json({ ...verified, maskedEmail: 'n***@example.test', emailRegistered: true })
    }
    if (path === endpoint) {
      assert.equal(init.method, 'GET')
      return Response.json({
        maskedEmail: null,
        emailConfirmed: false,
        codePending: false,
        resendCooldownSeconds: 0,
        emailRegistered: false,
        verifiedEmail: null,
      })
    }
    if (path === endpoint + '/send') {
      assert.deepEqual(body, { email: 'New.User@example.test' })
      return Response.json({ maskedEmail: 'n***@example.test', resendCooldownSeconds: 60 })
    }
    if (path === endpoint + '/verify') {
      assert.deepEqual(body, { code: '012345', email: 'New.User@example.test' })
      return Response.json(renewed)
    }
    if (path === '/api/auth/me') {
      assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer replacement')
      return Response.json(session.user)
    }
    throw new Error(`Unexpected request: ${path}`)
  })

  const adapter = security.forSettings(session, (next) => replacements.push(next), assert.fail)!
  const status = await adapter.status(new AbortController().signal)
  assert.equal(status.emailRegistered, false)
  assert.equal(status.maskedEmail, null)
  assert.deepEqual(await adapter.send('New.User@example.test'), {
    maskedEmail: 'n***@example.test',
    resendCooldownSeconds: 60,
  })
  assert.equal(
    (await adapter.verify('012345', 'New.User@example.test')).verifiedEmail,
    'account@example.test',
  )
  assert.equal(replacements.length, 1)
  assert.deepEqual(
    requests.map((item) => item.path),
    [endpoint, endpoint + '/send', endpoint + '/verify', '/api/auth/me', endpoint],
  )
})

test('optional registered email confirmation preserves case and reports a mismatch', async (t) => {
  const adapter = security.forSettings(
    session,
    () => assert.fail('Unexpected session replacement'),
    assert.fail,
  )!
  const message =
    'This address does not match your registered email. Check the address and try again.'
  t.mock.method(globalThis, 'fetch', async (path: string, init: RequestInit) => {
    assert.equal(path, endpoint + '/send')
    const { email } = JSON.parse(String(init.body))
    if (email === 'other@example.test') return Response.json({ message }, { status: 400 })
    assert.equal(email, 'Dana@Example.test')
    return Response.json({ maskedEmail: 'D***@Example.test', resendCooldownSeconds: 60 })
  })
  await assert.rejects(adapter.send('other@example.test'), { message })
  assert.deepEqual(await adapter.send(' Dana@Example.test '), {
    maskedEmail: 'D***@Example.test',
    resendCooldownSeconds: 60,
  })
})

test('Settings keeps provider diagnostics private when delivery fails', async (t) => {
  const adapter = security.forSettings(
    session,
    () => assert.fail('Unexpected session replacement'),
    assert.fail,
  )!
  const message = 'Email delivery is temporarily unavailable.'
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ message, details: 'private SMTP diagnostic' }, { status: 503 }),
  )
  await assert.rejects(adapter.send(), { message })
})

test('Settings rejects identity changes and expires unauthorized sessions', async (t) => {
  let expired = 0
  const adapter = security.forSettings(
    session,
    () => assert.fail('Unexpected session replacement'),
    () => expired++,
  )!
  const responses = [
    new Response(null, { status: 401 }),
    new Response(null, { status: 403 }),
    Response.json(renewed),
    Response.json({ ...session.user, id: 'other' }),
  ]
  t.mock.method(globalThis, 'fetch', async () => responses.shift())
  await assert.rejects(adapter.status(new AbortController().signal), /sign in again/)
  await assert.rejects(adapter.send(), /sign in again/)
  await assert.rejects(adapter.verify('012345'), /sign in again/)
  assert.equal(expired, 3)
})

test('retry handles offline and malformed status without leaking server errors', async (t) => {
  const adapter = security.forSettings(
    session,
    () => assert.fail('Unexpected session replacement'),
    assert.fail,
  )!
  const status = () => adapter.status(new AbortController().signal)
  const responses = [
    null,
    Response.json({ ...initial, maskedEmail: 'full@example.test' }),
    Response.json({ message: 'private server details' }, { status: 500 }),
    new Response(null, { status: 429 }),
    Response.json(initial),
  ]
  t.mock.method(globalThis, 'fetch', async () => {
    const result = responses.shift()
    if (!result) throw new Error('offline')
    return result
  })
  await assert.rejects(status(), /connection/)
  await assert.rejects(status(), /verification status/)
  await assert.rejects(status(), /Unable to complete/)
  await assert.rejects(status(), /Too many requests/)
  assert.deepEqual(await status(), initial)
})

test('invalid, expired and exhausted codes never replace the session', async (t) => {
  const adapter = security.forSettings(
    session,
    () => assert.fail('Unexpected session replacement'),
    assert.fail,
  )!
  let message = ''
  t.mock.method(globalThis, 'fetch', async () => Response.json({ message }, { status: 400 }))
  for (message of [
    'The code is incorrect or has expired. Check your email or request a new code.',
    'This code has expired. Request a new code.',
    'Too many incorrect codes. Request a new code.',
  ]) {
    await assert.rejects(adapter.verify('012345'), { message })
  }
})

test('shared Settings only enables verification with authenticated Real Mode access', async (t) => {
  const hooks = registerSsrHooks()
  t.after(() => hooks.deregister())
  const fetch = t.mock.method(globalThis, 'fetch', assert.fail)
  const { SettingsPage, EmailVerificationContext } = await tsImport(
    '../src/modules/shared/index.ts',
    options,
  )
  const settings = createElement(SettingsPage, { adapter: { account: [] } })
  assert.doesNotMatch(renderToStaticMarkup(settings), /Email &amp; Security/)
  const render = (value: ReturnType<typeof security.forSettings>) =>
    renderToStaticMarkup(createElement(EmailVerificationContext.Provider, { value }, settings))
  for (const value of [
    createAccountSecurityService('demo').forSettings(session, noop, noop),
    security.forSettings(null, noop, noop),
    security.forSettings({ mode: 'demo', user: session.user }, noop, noop),
    security.forSettings({ ...session, setupStep: 'password' }, noop, noop),
    security.forSettings({ ...session, setupStep: 'email' }, noop, noop),
  ]) {
    assert.equal(value, null)
    assert.doesNotMatch(render(value), /Email &amp; Security|Email Verified/)
  }
  assert.match(
    render(security.forSettings(session, noop, noop)),
    /Email &amp; Security.*Loading email verification status/,
  )
  assert.equal(fetch.mock.callCount(), 0)
})

test('security panel renders accessible verification, cooldown, retry, and success states', async (t) => {
  const hooks = registerSsrHooks()
  t.after(() => hooks.deregister())
  const { EmailVerificationContent } = await tsImport(
    '../src/modules/shared/settings/EmailVerificationPanel.tsx',
    options,
  )
  const render = (props: object) =>
    renderToStaticMarkup(
      createElement(EmailVerificationContent, {
        status: initial,
        action: null,
        error: '',
        code: '',
        email: '',
        onCode: noop,
        onEmail: noop,
        onSend: noop,
        onVerify: noop,
        onRetry: noop,
        ...props,
      }),
    )
  assert.match(render({}), /Not verified.*e\*\*\*@example.test.*Send Verification Code/)
  const registered = render({ registeredEmail: 'Mixed.Case@Example.test' })
  assert.match(registered, /Not verified.*Mixed\.Case@Example\.test.*Send Verification Code/)
  assert.doesNotMatch(registered, /Email Verified/)
  assert.match(render({}), /Confirm registered email \(optional\)/)
  assert.doesNotMatch(render({}), /disabled="">Send Verification Code/)
  assert.match(
    render({ email: 'wrong' }),
    /valid email address.*disabled="">Send Verification Code/,
  )
  assert.match(
    render({ status: { ...initial, maskedEmail: 'D***@Example.test' } }),
    /D\*\*\*@Example.test/,
  )
  assert.match(render({ status: null, error: 'Offline' }), /role="alert">Offline.*Retry/)
  const missing = render({ status: { ...initial, maskedEmail: null, emailRegistered: false } })
  assert.match(missing, /Not provided.*Work email address.*type="email".*Send Verification Code/)
  assert.match(missing, /No email is registered/)
  assert.doesNotMatch(missing, /contact your administrator/)
  const registrationStatus = { ...initial, maskedEmail: null, emailRegistered: false }
  for (const email of [
    'not-an-email',
    'two@@gmail.com',
    'user name@gmail.com',
    'missing-domain@',
    'x@gmail',
  ]) {
    assert.match(
      render({ status: registrationStatus, email }),
      /disabled="">Send Verification Code/,
      `Expected ${email} to be rejected`,
    )
  }
  for (const email of [
    'new@example.test',
    'sandeepa@gmail.com',
    'user.name+tag@sub.example.co.uk',
    `${'a'.repeat(242)}@example.com`,
  ]) {
    assert.doesNotMatch(
      render({ status: registrationStatus, email }),
      /disabled="">Send Verification Code/,
      `Expected ${email} to be accepted`,
    )
  }
  const registrationPending = render({
    status: { ...pending, maskedEmail: 'n***@example.test', emailRegistered: false },
    email: 'new@example.test',
  })
  assert.match(
    registrationPending,
    /Email to verify.*n\*\*\*@example\.test.*Re-enter email address to continue.*new@example\.test/,
  )
  assert.match(registrationPending, /Six-digit verification code.*Verify Email/)
  assert.match(render({ action: 'sending' }), /Sending your verification code.*disabled=""/)
  const input = render({ status: pending, code: '01234' })
  assert.match(input, /Code sent.*Six-digit verification code.*one-time-code/)
  assert.match(input, /disabled="">Verify Email.*disabled="">Resend Verification Code in 35s/)
  const ready = render({ status: { ...pending, resendCooldownSeconds: 0 }, code: '012345' })
  assert.doesNotMatch(ready, /disabled=/)
  assert.match(ready, /Verify Email.*Resend Verification Code/)
  assert.match(
    render({ status: pending, action: 'verifying' }),
    /Verifying your code.*aria-busy="true"/,
  )
  for (const error of ['Incorrect code', 'Expired code']) {
    assert.match(
      render({ status: pending, error }),
      new RegExp('role="alert">' + error + '.*Refresh status'),
    )
  }
  const verifiedView = render({ status: verified })
  assert.match(
    verifiedView,
    /Email Verified.*Verified work email.*account@example\.test.*Forgot Password/,
  )
  assert.doesNotMatch(verifiedView, /<form|<input|Send Verification Code/)
})

test('narrow Settings layouts stack verification controls and wrap long addresses', async () => {
  const css = await readFile(
    new URL('../src/modules/shared/settings/email-verification.css', import.meta.url),
    'utf8',
  )
  assert.match(
    css,
    /@media \(max-width: 600px\)[\s\S]*\.sp-email-actions > \*[^{]*\{\s*width: 100%/,
  )
  assert.match(css, /overflow-wrap: anywhere/)
})
