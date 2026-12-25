import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { tsImport } from 'tsx/esm/api'
import { withoutLayout } from './source-text.ts'
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { createAdminSettingsService } from '../src/modules/admin/services/adminSettingsService.ts'
import { demoSettings } from '../src/modules/admin/data/mocks/settingsData.ts'
import {
  passwordUnavailableMessage,
  resolveAppearance,
  settingsDirty,
  validatePassword,
  validateProfile,
  validateRealProfile,
  validateSettings,
} from '../src/modules/admin/utils/settings.ts'
import { notificationPreferences } from '../src/modules/admin/types/settingsTypes.ts'
import { adminSettingsAssets } from '../src/modules/admin/assets/settingsAssets.ts'
import {
  adminAppearanceKey,
  readAppearance,
  writeAppearance,
} from '../src/modules/admin/utils/appearancePreference.ts'
import { adminPageHash, parseAdminPage } from '../src/modules/admin/utils/access.ts'
import { createAdminProductService } from '../src/modules/admin/services/adminProductService.ts'
import { createAdminAccessService } from '../src/modules/admin/services/adminAccessService.ts'
import type { DemoSession, RealSession } from '../src/services/auth.ts'
import type { AccountSettingsData } from '../src/modules/admin/types/settingsTypes.ts'
import { AuthServiceError } from '../src/services/auth.ts'
import { FieldValidationError } from '../src/modules/admin/utils/fieldErrors.ts'

const session = (): DemoSession => ({
  mode: 'demo',
  user: { id: 'demo-admin-settings', username: 'demo-fixture', roles: ['Admin'] },
})
const settings = (): AccountSettingsData => ({
  ...structuredClone(demoSettings),
  appearance: 'light',
})

test('A04 profile is explicitly fictional and its defaults match the notification design', async () => {
  const data = await createAdminSettingsService(session(), 'light').getSettings()
  assert.equal(data.profile.fullName, 'Demo Administrator')
  assert.equal(data.profile.email, 'admin@example.test')
  assert.deepEqual(data.notifications, {
    lowStock: true,
    purchaseOrders: true,
    userRoles: true,
    email: false,
  })
  assert.equal(
    (await createAdminSettingsService(session(), 'dark').getSettings()).appearance,
    'dark',
  )
})
test('profile validation checks required name, work email and optional phone without asserting a global email uniqueness rule', () => {
  assert.deepEqual(Object.keys(validateProfile({ fullName: '', email: '', phone: '' })).sort(), [
    'email',
    'fullName',
  ])
  for (const email of ['not-an-email', 'missing@domain', 'spaces @example.test', 'x'.repeat(255)])
    assert.ok(validateProfile({ ...demoSettings.profile, email }).email)
  assert.ok(validateProfile({ ...demoSettings.profile, fullName: 'x'.repeat(121) }).fullName)
  assert.deepEqual(validateProfile({ ...demoSettings.profile, phone: '' }), {})
  assert.deepEqual(validateProfile({ ...demoSettings.profile, phone: '+94 (11) 234-5678' }), {})
  assert.ok(validateProfile({ ...demoSettings.profile, phone: 'call me' }).phone)
})
test('Real profile validation does not require or edit email because the account email is read-only', () => {
  assert.deepEqual(validateRealProfile({ fullName: 'Current User', phone: '' }), {})
  assert.ok(validateRealProfile({ fullName: '', phone: '' }).fullName)
  assert.ok(validateRealProfile({ fullName: 'Current User', phone: 'not a phone' }).phone)
})
test('dirty detection includes profile, every notification and appearance and clears when restored', () => {
  const saved = settings()
  assert.equal(settingsDirty(saved, structuredClone(saved)), false)
  for (const { key } of notificationPreferences) {
    const changed = settings()
    changed.notifications[key] = !changed.notifications[key]
    assert.equal(settingsDirty(saved, changed), true)
  }
  const changed = settings()
  changed.profile.fullName += ' Updated'
  assert.equal(settingsDirty(saved, changed), true)
  changed.profile = { ...saved.profile }
  assert.equal(settingsDirty(saved, changed), false)
  changed.appearance = 'system'
  assert.equal(settingsDirty(saved, changed), true)
})
test('appearance resolves Light/Dark explicitly and System from the current media preference', () => {
  for (const systemDark of [false, true]) {
    assert.equal(resolveAppearance('light', systemDark), 'light')
    assert.equal(resolveAppearance('dark', systemDark), 'dark')
    assert.equal(resolveAppearance('system', systemDark), systemDark ? 'dark' : 'light')
  }
})
test('demo save trims profile values and commits profile/preferences/appearance together without mutating auth or its input', async () => {
  const identity = session(),
    original = structuredClone(identity),
    service = createAdminSettingsService(identity, 'light')
  const input = settings()
  input.profile = {
    fullName: ' Demo Edited Admin ',
    email: ' edited@example.test ',
    phone: ' +94 112345678 ',
  }
  input.notifications.email = true
  input.appearance = 'system'
  const saved = await service.saveSettings(input)
  assert.equal(saved.profile.fullName, 'Demo Edited Admin')
  assert.equal(saved.profile.email, 'edited@example.test')
  assert.equal(saved.profile.phone, '+94 112345678')
  assert.equal(saved.notifications.email, true)
  assert.equal(saved.appearance, 'system')
  assert.equal(input.profile.fullName, ' Demo Edited Admin ')
  assert.deepEqual(identity, original)
  input.profile.fullName = 'Input mutation'
  saved.notifications.email = false
  assert.equal((await service.getSettings()).profile.fullName, 'Demo Edited Admin')
  assert.equal((await service.getSettings()).notifications.email, true)
})
test('invalid settings save is atomic and rejects invalid notification or appearance values', async () => {
  const service = createAdminSettingsService(session(), 'light'),
    before = await service.getSettings(),
    invalid = settings()
  invalid.profile.email = 'invalid'
  invalid.notifications.email = true
  await assert.rejects(service.saveSettings(invalid), FieldValidationError)
  assert.deepEqual(await service.getSettings(), before)
  const badAppearance: unknown = { ...settings(), appearance: 'unknown' }
  assert.ok(validateSettings(badAppearance as AccountSettingsData).appearance)
  const badNotification = settings()
  delete (badNotification.notifications as Partial<typeof badNotification.notifications>).email
  assert.ok(validateSettings(badNotification).notifications)
})
test('password preview validates required fields, configured Identity policy, equality and confirmation without storing input', () => {
  const currentPassword = crypto.randomUUID(),
    newPassword = `aA1!${crypto.randomUUID()}`
  assert.deepEqual(
    Object.keys(
      validatePassword({ currentPassword: '', newPassword: '', confirmPassword: '' }),
    ).sort(),
    ['confirmPassword', 'currentPassword', 'newPassword'],
  )
  assert.ok(
    validatePassword({ currentPassword, newPassword: 'x', confirmPassword: 'x' }).newPassword,
  )
  assert.ok(
    validatePassword({ currentPassword, newPassword, confirmPassword: `${newPassword}different` })
      .confirmPassword,
  )
  assert.ok(
    validatePassword({ currentPassword: newPassword, newPassword, confirmPassword: newPassword })
      .newPassword,
  )
  assert.deepEqual(
    validatePassword({ currentPassword, newPassword, confirmPassword: newPassword }),
    {},
  )
})
test('demo password changes remain unavailable and do not accept a success path', async () => {
  const demo = session(),
    real: RealSession = { ...session(), mode: 'real', accessToken: 'synthetic-test-only-token' }
  const demoService = createAdminSettingsService(demo, 'light')
  await assert.rejects(demoService.changePassword('fictional', 'fictional'), {
    message: passwordUnavailableMessage,
  })
  const realService = createAdminSettingsService(real, 'light')
  assert.equal(realService.mode, 'real')
  assert.deepEqual(await createAdminSettingsService(demo, 'light').getSettings(), settings())
})
test('Real settings read and update only the current profile; Demo mode remains isolated from API requests', async () => {
  const original = globalThis.fetch,
    calls: { url: string; init?: RequestInit }[] = []
  globalThis.fetch = async (input, init) => {
    const url = String(input)
    calls.push({ url, init })
    if (url === '/api/admin/account-settings')
      return new Response(
        JSON.stringify({
          fullName: 'Real Administrator',
          username: 'admin-live',
          email: 'admin@aurevix.test',
          phoneNumber: '+94 77 123 4567',
        }),
        { status: 200 },
      )
    if (url === '/api/admin/account-settings/profile') return new Response(null, { status: 204 })
    return new Response(null, { status: 500 })
  }
  try {
    const real: RealSession = {
        mode: 'real',
        user: session().user,
        accessToken: 'synthetic-test-only-token',
      },
      service = createAdminSettingsService(real, 'dark')
    const loaded = await service.getSettings()
    assert.equal(loaded.profile.fullName, 'Real Administrator')
    assert.equal(loaded.profile.email, 'admin@aurevix.test')
    assert.equal(loaded.profile.username, 'admin-live')
    const edited = {
      ...loaded,
      profile: { ...loaded.profile, fullName: 'Updated Name', phone: '+94 11 234 5678' },
    }
    await service.saveSettings(edited)
    assert.deepEqual(
      calls.map((call) => call.url),
      ['/api/admin/account-settings', '/api/admin/account-settings/profile'],
    )
    assert.equal(
      calls[0].init?.headers && (calls[0].init.headers as Record<string, string>).Authorization,
      `Bearer ${real.accessToken}`,
    )
    assert.deepEqual(JSON.parse(String(calls[1].init?.body)), {
      fullName: 'Updated Name',
      phoneNumber: '+94 11 234 5678',
    })
    assert.equal(
      (JSON.parse(String(calls[1].init?.body)) as Record<string, unknown>).email,
      undefined,
    )
    const beforeDemo = calls.length
    const demo = createAdminSettingsService(session(), 'light')
    await demo.saveSettings(settings())
    await demo.changePassword('fictional', 'fictional').catch(() => {})
    assert.equal(calls.length, beforeDemo)
  } finally {
    globalThis.fetch = original
  }
})
test('Admin appearance preference is scoped by mode and user and tolerates invalid or blocked storage', async () => {
  const values = new Map<string, string>()
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value)
    },
  }
  const realKey = adminAppearanceKey('real', 'admin-1'),
    demoKey = adminAppearanceKey('demo', 'admin-1')
  assert.notEqual(realKey, demoKey)
  assert.notEqual(realKey, adminAppearanceKey('real', 'admin-2'))
  assert.equal(readAppearance(storage, realKey, 'light'), 'light')
  writeAppearance(storage, realKey, 'system')
  assert.equal(readAppearance(storage, realKey, 'light'), 'system')
  values.set(realKey, 'invalid')
  assert.equal(readAppearance(storage, realKey, 'dark'), 'dark')
  const blocked = {
    getItem() {
      throw new Error('blocked')
    },
    setItem() {
      throw new Error('blocked')
    },
  }
  assert.equal(readAppearance(blocked, realKey, 'light'), 'light')
  assert.doesNotThrow(() => writeAppearance(blocked, realKey, 'dark'))
})
test('Admin settings render username read-only and explain unavailable Real notification preferences', async () => {
  const page = await readFile(
    new URL('../src/modules/admin/pages/AdminAccountSettings.tsx', import.meta.url),
    'utf8',
  )
  assert.match(page, /key: 'username',[^}]*readOnly: true/)
  assert.match(page, /Not available in Real Mode; no preference is saved/)
  assert.match(page, /supported: service\.mode === 'demo'/)
})
test('Admin appearance reuses shared responsive theme cards with scoped focus styling', async () => {
  const component = await readFile(
    new URL('../src/modules/shared/settings/AppearanceOptions.tsx', import.meta.url),
    'utf8',
  )
  const adminCss = await readFile(
    new URL('../src/modules/admin/styles/settings.css', import.meta.url),
    'utf8',
  )
  const sharedCss = await readFile(
    new URL('../src/modules/shared/styles/shared.css', import.meta.url),
    'utf8',
  )
  assert.match(component, /aria-pressed=\{value === theme\}/)
  assert.match(
    withoutLayout(sharedCss),
    /\.sp-settings-themes\{display:grid;grid-template-columns:repeat\(auto-fit,minmax\(150px,1fr\)\)/,
  )
  assert.match(withoutLayout(sharedCss), /@media\(max-width:560px\)/)
  assert.match(withoutLayout(sharedCss), /\.sp-settings-fields[^}]*grid-template-columns:1fr/)
  assert.match(
    adminCss,
    /\.av-admin-access--settings \.av-settings-appearance \{\s*width: 100%;\s*\}/,
  )
  assert.match(adminCss, /\.av-settings-appearance button:focus-visible/)
  assert.doesNotMatch(adminCss, /width: 286px|repeat\(3, minmax\(0, 1fr\)\)/)
})
test('Admin password change uses the shared Branch Manager form and password policy', async () => {
  const adminPage = await readFile(
    new URL('../src/modules/admin/pages/AdminAccountSettings.tsx', import.meta.url),
    'utf8',
  )
  const settingsPage = await readFile(
    new URL('../src/modules/shared/settings/SettingsPage.tsx', import.meta.url),
    'utf8',
  )
  const changePassword = await readFile(
    new URL('../src/modules/shared/settings/ChangePassword.tsx', import.meta.url),
    'utf8',
  )
  const passwordField = await readFile(
    new URL('../src/shared/auth/PasswordFields.tsx', import.meta.url),
    'utf8',
  )
  const sharedStyles = await readFile(
    new URL('../src/modules/shared/styles/shared.css', import.meta.url),
    'utf8',
  )
  const adminStyles = await readFile(
    new URL('../src/modules/admin/styles/settings.css', import.meta.url),
    'utf8',
  )
  assert.match(
    adminPage,
    /password:\s*\{[\s\S]*rules: passwordRules,[\s\S]*strength: passwordStrength/,
  )
  assert.match(
    withoutLayout(adminPage),
    /validate:\(currentPassword,newPassword,confirmPassword\)=>Object\.values\(validatePassword\(/,
  )
  assert.match(
    adminPage,
    /await service\.changePassword\(currentPassword, newPassword\)[\s\S]*if \(service\.mode === 'real'\) onPasswordChanged\?\.\(\)/,
  )
  assert.match(
    withoutLayout(settingsPage),
    /adapter\.password&&<ChangePasswordadapter=\{adapter\.password\}\/>/,
  )
  assert.match(
    changePassword,
    /<h2>Change password<\/h2>\s*<p>Verify your current password before choosing a replacement\.<\/p>/,
  )
  assert.match(changePassword, /className="sp-password-form"/)
  const { ChangePassword } = await tsImport('../src/modules/shared/settings/ChangePassword.tsx', {
    parentURL: import.meta.url,
    tsconfig: './tsconfig.app.json',
  })
  const form = renderToStaticMarkup(
    createElement(ChangePassword, {
      adapter: { supported: true, changePassword: async () => undefined },
    }),
  )
  for (const [name, label, autoComplete] of [
    ['current', 'Current password', 'current-password'],
    ['new', 'New password', 'new-password'],
    ['confirm', 'Confirm new password', 'new-password'],
  ]) {
    assert.match(form, new RegExp(`<label[^>]*>${label}</label>`))
    assert.match(form, new RegExp(`autoComplete="${autoComplete}" name="${name}"`))
  }
  assert.match(passwordField, /aria-pressed=\{visible\}/)
  assert.match(
    passwordField,
    /aria-label=\{`\$\{visible \? 'Hide' : 'Show'\} \$\{label\.toLowerCase\(\)\}`\}/,
  )
  assert.match(
    withoutLayout(sharedStyles),
    /\.sp-password-form\{display:grid;grid-template-columns:minmax\(0,1fr\)minmax\(230px,0\.65fr\)/,
  )
  assert.match(withoutLayout(sharedStyles), /\.sp-password-guidance\{grid-column:2;grid-row:1/)
  assert.match(
    withoutLayout(sharedStyles),
    /\.sp-password-form>footer\{grid-column:1\/-1;display:flex/,
  )
  assert.match(
    withoutLayout(sharedStyles),
    /@media\(max-width:900px\)[\s\S]*?\.sp-password-form\{grid-template-columns:1fr;?\}/,
  )
  assert.doesNotMatch(
    adminStyles,
    /av-settings-password|av-settings-password-fields|av-settings-password-submit/,
  )
})
test('Real password change sends only current and new password to the authenticated endpoint', async () => {
  const original = globalThis.fetch
  let captured: { url: string; init?: RequestInit } = { url: '', init: undefined }
  globalThis.fetch = async (input, init) => {
    captured = { url: String(input), init }
    return new Response(null, { status: 204 })
  }
  try {
    const identity: RealSession = {
      mode: 'real',
      user: session().user,
      accessToken: 'synthetic-test-only-token',
    }
    await createAdminSettingsService(identity, 'light').changePassword(
      'current-secret',
      'new-secret',
    )
    assert.equal(captured?.url, '/api/auth/change-password')
    assert.equal(
      (captured?.init?.headers as Record<string, string>).Authorization,
      `Bearer ${identity.accessToken}`,
    )
    assert.deepEqual(JSON.parse(String(captured?.init?.body)), {
      currentPassword: 'current-secret',
      newPassword: 'new-secret',
    })
    assert.equal(String(captured?.init?.body).includes('confirmPassword'), false)
  } finally {
    globalThis.fetch = original
  }
})
test('Real profile authorization failures are distinguished from service outages without demo fallback', async () => {
  const original = globalThis.fetch,
    identity: RealSession = {
      mode: 'real',
      user: session().user,
      accessToken: 'synthetic-test-only-token',
    }
  try {
    globalThis.fetch = async () => new Response(null, { status: 401 })
    await assert.rejects(
      createAdminSettingsService(identity, 'light').getSettings(),
      (error: unknown) => error instanceof AuthServiceError && error.kind === 'authentication',
    )
    globalThis.fetch = async () => new Response(null, { status: 403 })
    await assert.rejects(
      createAdminSettingsService(identity, 'light').getSettings(),
      (error: unknown) => error instanceof AuthServiceError && error.kind === 'authorization',
    )
    globalThis.fetch = async () => {
      throw new Error('synthetic outage')
    }
    await assert.rejects(
      createAdminSettingsService(identity, 'light').getSettings(),
      /could not reach the service/,
    )
  } finally {
    globalThis.fetch = original
  }
})
test('non-Admin settings access is rejected for reads, saves and password requests', async () => {
  for (const role of [
    'PurchasingManager',
    'BranchManager',
    'BranchStaff',
    'WarehouseManager',
    'WarehouseStaff',
    'Supplier',
    '',
  ]) {
    const identity = session()
    identity.user.roles = role ? [role] : []
    const service = createAdminSettingsService(identity, 'light')
    for (const operation of [
      () => service.getSettings(),
      () => service.saveSettings(settings()),
      () => service.changePassword('x', 'y'),
    ])
      await assert.rejects(operation(), /Admin access is required/)
  }
})
test('fresh demo sessions reset settings without changing Products, Users & Roles, or fictional fixtures', async () => {
  const initial = structuredClone(demoSettings),
    products = await createAdminProductService('demo').getCatalog(),
    access = await createAdminAccessService('demo').getSnapshot()
  const first = createAdminSettingsService(session(), 'light'),
    second = createAdminSettingsService(session(), 'light'),
    input = settings()
  input.profile.fullName = 'Edited'
  input.notifications.lowStock = false
  await first.saveSettings(input)
  assert.deepEqual(await second.getSettings(), settings())
  assert.deepEqual(demoSettings, initial)
  assert.deepEqual(await createAdminProductService('demo').getCatalog(), products)
  assert.deepEqual(await createAdminAccessService('demo').getSnapshot(), access)
})
test('Settings routing preserves all existing destinations and does not create Audit Logs or grant access from a hash', async () => {
  for (const page of ['dashboard', 'users', 'roles', 'products', 'references', 'settings'] as const)
    assert.equal(parseAdminPage(adminPageHash(page)), page)
  for (const hash of [
    '#/admin/settings/password',
    '#/admin/settings?role=Admin',
    '#/admin/audit-logs/unknown',
    '#/admin/A09',
  ])
    assert.equal(parseAdminPage(hash), 'dashboard')
  const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
  assert.match(app, /session && session\.user\.roles\.includes\('Admin'\)/)
  const sessionHook = await readFile(new URL('../src/app/useSession.ts', import.meta.url), 'utf8')
  assert.match(sessionHook, /sessionRef\.current !== expectedSession/)
  const adminDashboard = await readFile(
    new URL('../src/modules/admin/pages/AdminDashboard.tsx', import.meta.url),
    'utf8',
  )
  assert.match(adminDashboard, /onSessionEnded\?\.\(session, 'expired'\)/)
  const auth = await readFile(
    new URL('../src/services/api/authService.ts', import.meta.url),
    'utf8',
  )
  assert.match(auth, /checkAdminAccess\(reply\.accessToken\)/)
  const routeSelection = app.slice(
    app.indexOf(
      "if (session?.mode === 'demo' && session.user.roles.includes('PurchasingManager'))",
    ),
  )
  assert.ok(
    routeSelection.indexOf("roles.includes('PurchasingManager')") <
      routeSelection.indexOf("roles.includes('Admin')"),
  )
})
test('A04 theme-specific SVGs exist locally at their original dimensions, including 42×24 notification switches', async () => {
  for (const pair of Object.values(adminSettingsAssets))
    for (const asset of Object.values(pair)) {
      const file = new URL(`../public${asset.src}`, import.meta.url)
      assert.ok((await stat(file)).size > 0)
      const root = (await readFile(file, 'utf8')).match(/<svg\b[^>]*>/)?.[0] ?? ''
      assert.equal(Number(root.match(/\bwidth="([\d.]+)"/)?.[1]), asset.width)
      assert.equal(Number(root.match(/\bheight="([\d.]+)"/)?.[1]), asset.height)
    }
})
