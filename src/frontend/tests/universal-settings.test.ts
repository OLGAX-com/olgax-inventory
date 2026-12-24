import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { tsImport } from 'tsx/esm/api'
import { AuthServiceError, type RealSession } from '../src/services/auth.ts'
import { loadSettingsAccount } from '../src/modules/shared/settings/account.ts'
import { createSettingsAdapter } from '../src/modules/shared/settings/createSettingsAdapter.ts'
import { registerSsrHooks } from './ssr-load-hook.ts'

const roles = {
  Admin: 'admin/pages/AdminAccountSettings',
  BranchManager: 'branch/real/BranchWorkflow',
  BranchStaff: 'branch/real/BranchWorkflow',
  WarehouseManager: 'warehouse/pages/SettingsPage',
  WarehouseStaff: 'warehouse-staff/pages/Settings',
  Supplier: 'supplier/pages/LiveAccount',
  PurchasingManager: 'purchasing/pages/RealPurchasingPreferencesPage',
}
const hooks = registerSsrHooks()
const { SettingsPage, EmailVerificationContext, usePersistedTheme } = await tsImport('../src/modules/shared/index.ts',
  { parentURL: import.meta.url, tsconfig: './tsconfig.app.json' })
hooks.deregister()

for (const [role, source] of Object.entries(roles)) {
  test(role + ' uses the same Real Settings template, own identity and authorized edits', async t => {
    const route = await readFile(new URL('../src/modules/' + source + '.tsx', import.meta.url), 'utf8')
    assert.match(route, /<SharedSettingsPage\b/)
    if (role.startsWith('Branch')) {
      const entry = role === 'BranchManager' ? 'branch/BranchManagerModule' : 'branch-staff/BranchStaffModule'
      assert.match(await readFile(new URL('../src/modules/' + entry + '.tsx', import.meta.url), 'utf8'), /<BranchWorkspace\b/)
    }
    const user = { id: role, username: 'login-' + role, roles: [role] }
    const session: RealSession = { user, mode: 'real', accessToken: 'fixture' }
    const payload = { ...user, fullName: 'Authenticated Name', email: 'My.Name@Example.test' }
    t.mock.method(globalThis, 'fetch', async (path: string, init: RequestInit) => {
      assert.equal(path, '/api/auth/me/settings')
      assert.equal(init.cache, 'no-store')
      assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer fixture')
      return Response.json(payload)
    })
    const account = await loadSettingsAccount(session, new AbortController().signal)
    const name = t.mock.fn(async () => {})
    const saveName = role === 'PurchasingManager' ? undefined : name
    const theme = t.mock.fn()
    const saved = t.mock.fn()
    const adapter = createSettingsAdapter({
      theme: 'light', onThemeChange: theme, saveName, changePassword: assert.fail,
    }, { id: user.id, account, saved, retry: assert.fail })
    assert.deepEqual(adapter.account.map(f => f.readOnly), [!saveName, true, true, true])
    const html = renderToStaticMarkup(createElement(EmailVerificationContext.Provider, {
      value: { accountId: user.id, status: assert.fail, send: assert.fail, verify: assert.fail },
    }, createElement(SettingsPage, { adapter })))
    assert.deepEqual(Array.from(html.matchAll(/<h2[^>]*>(.*?)<\/h2>/g), result => result[1]),
      ['Account information', 'Appearance &amp; theme', 'Email &amp; Security', 'Change password'])
    assert.match(html, /Full name.*Authenticated Name.*Username.*Email address.*My.Name@Example.test.*Account role/)
    assert.ok(html.includes(user.username))
    assert.ok(html.includes(role.replace(/([a-z])([A-Z])/g, '$1 $2')))
    assert.match(html, /Loading email verification status/)
    assert.doesNotMatch(html, /Email Verified|>System</)
    assert.match(html, /aria-pressed="true".*Light.*aria-pressed="false".*Dark/)
    assert.equal((html.match(/type="password"/g) ?? []).length, 3)
    await adapter.theme?.onChange?.('dark')
    assert.deepEqual(theme.mock.calls[0].arguments, ['dark'])
    if (saveName) {
      await adapter.onSaveAccount!({ fullName: '  Edited Name  ', role: 'Admin', username: 'other', email: 'other@example.test' })
      assert.deepEqual(name.mock.calls[0].arguments, ['Edited Name', {}])
      assert.deepEqual(saved.mock.calls[0].arguments, ['Edited Name'])
      await assert.rejects(async () => adapter.onSaveAccount!({ fullName: '   ' }), /full name/)
    } else {
      assert.equal(adapter.onSaveAccount, undefined)
      assert.doesNotMatch(html, /Save Changes/)
    }
  })
}

test('rejects setup tokens and mismatched account or role responses', async t => {
  const session: RealSession = {
    mode: 'real', accessToken: 'fixture', user: { id: 'one', username: 'first', roles: ['Supplier'] },
  }
  const signal = new AbortController().signal
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({
    ...session.user, id: 'two', fullName: 'Other', email: 'other@example.test',
  }))
  await assert.rejects(loadSettingsAccount({ ...session, setupStep: 'email' }, signal))
  assert.equal(fetch.mock.callCount(), 0)
  await assert.rejects(loadSettingsAccount(session, signal), /does not match/)
  fetch.mock.mockImplementation(async () => Response.json({
    ...session.user, roles: ['Admin'], fullName: '', email: '',
  }))
  await assert.rejects(loadSettingsAccount(session, signal), /does not match/)
})

test('a missing Settings API gives recovery instructions, then retry loads the signed-in profile', async t => {
  const user = { id: 'self', username: 'account', roles: ['BranchManager'] }
  const session: RealSession = { mode: 'real', accessToken: 'fixture', user }
  const signal = new AbortController().signal
  const request = t.mock.method(globalThis, 'fetch', async () => new Response('untrusted body', { status: 404 }))
  const props = { theme: 'light' as const, onThemeChange: assert.fail, changePassword: assert.fail, saveName: assert.fail }
  const actions = { id: user.id, saved: assert.fail, retry: assert.fail }
  await assert.rejects(loadSettingsAccount(session, signal), error => {
    assert.ok(error instanceof AuthServiceError && error.kind === 'service')
    const adapter = createSettingsAdapter(props, { ...actions, account: null, accountError: error.message })
    const html = renderToStaticMarkup(createElement(SettingsPage, { adapter }))
    assert.match(html, /Settings API was not found.*restart.*Retry/)
    assert.doesNotMatch(html, /untrusted body|Save Changes/)
    return true
  })
  request.mock.mockImplementation(async () => Response.json({ ...user, fullName: 'Own Name', email: 'Own@Example.test' }))
  const account = await loadSettingsAccount(session, signal)
  const adapter = createSettingsAdapter(props, { ...actions, account })
  const html = renderToStaticMarkup(createElement(SettingsPage, { adapter }))
  assert.match(html, /Own Name.*Own@Example.test.*Save Changes/)
  assert.doesNotMatch(html, /Settings API was not found/)
})

test('expired or forbidden sessions never fall back to a cached profile', async t => {
  const user = { id: 'self', username: 'account', roles: ['WarehouseStaff'] }
  const session: RealSession = { mode: 'real', accessToken: 'fixture', user }
  const request = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 401 }))
  for (const status of [401, 403]) {
    request.mock.mockImplementation(async () => new Response(null, { status }))
    await assert.rejects(loadSettingsAccount(session, new AbortController().signal),
      error => error instanceof AuthServiceError && error.kind === 'authentication')
  }
  assert.equal(request.mock.callCount(), 2)
})

test('Settings uses the bundled portal font and inherits it in form controls', async () => {
  const css = await readFile(new URL('../src/modules/shared/settings/settings.css', import.meta.url), 'utf8')
  assert.match(css, /'Aurevix Inter', Inter, Arial, sans-serif/)
  assert.match(css, /:is\(button, input, select, textarea\)\s*\{\s*font-family: inherit/)
  assert.doesNotMatch(css, /system-ui|monospace/)
})

test('a failed name write never marks the account as saved', async () => {
  const adapter = createSettingsAdapter({
    theme: 'dark', onThemeChange: assert.fail, changePassword: assert.fail,
    saveName: async () => { throw new Error('Conflict') },
  }, { id: 'self', account: { id: 'self', username: 'self', roles: ['FutureRole'], email: '', fullName: '' },
    retry: assert.fail, saved: assert.fail })
  assert.equal(adapter.account[3].value, 'Future Role')
  await assert.rejects(async () => adapter.onSaveAccount!({ fullName: 'Valid name' }), /Conflict/)
})

test('account-scoped appearance survives remounts without leaking to another account', () => {
  const storage = new Map<string, string>()
  const before = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  } } })
  const applied: string[] = []
  let select: (theme: 'light' | 'dark') => void = assert.fail
  function Probe({ id }: { id: string }) {
    const { theme, changeTheme } = usePersistedTheme('settings:' + id, 'light', (value: string) => applied.push(value))
    select = changeTheme
    return createElement('span', null, theme)
  }
  const render = (id: string) => renderToStaticMarkup(createElement(Probe, { id }))
  try {
    assert.equal(render('first'), '<span>light</span>')
    select('dark')
    assert.deepEqual(applied, ['dark'])
    assert.equal(render('second'), '<span>light</span>')
    assert.equal(render('first'), '<span>dark</span>')
    select('light')
    assert.equal(render('first'), '<span>light</span>')
    assert.equal(storage.size, 1)
  } finally {
    if (before) Object.defineProperty(globalThis, 'window', before)
    else Reflect.deleteProperty(globalThis, 'window')
  }
})
