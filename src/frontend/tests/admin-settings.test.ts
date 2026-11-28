import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { createAdminSettingsService } from '../src/modules/admin/services/adminSettingsService.ts'
import { demoSettings } from '../src/modules/admin/mocks/settingsData.ts'
import { passwordUnavailableMessage, resolveAppearance, settingsDirty, SettingsValidationError, validatePassword, validateProfile, validateSettings } from '../src/modules/admin/utils/settings.ts'
import { notificationPreferences } from '../src/modules/admin/settingsTypes.ts'
import { adminSettingsAssets } from '../src/modules/admin/settingsAssets.ts'
import { adminPageHash, parseAdminPage } from '../src/modules/admin/utils/access.ts'
import { createAdminProductService } from '../src/modules/admin/services/adminProductService.ts'
import { createAdminAccessService } from '../src/modules/admin/services/adminAccessService.ts'
import type { DemoSession, RealSession } from '../src/services/auth.ts'
import type { AccountSettingsData } from '../src/modules/admin/settingsTypes.ts'

const session = (): DemoSession => ({ mode: 'demo', user: { id: 'demo-admin-settings', username: 'demo-fixture', roles: ['Admin'] } })
const settings = (): AccountSettingsData => ({ ...structuredClone(demoSettings), appearance: 'light' })

test('A04 profile is explicitly fictional and its defaults match the notification design', async () => {
  const data = await createAdminSettingsService(session(), 'light').getSettings()
  assert.equal(data.profile.fullName, 'Demo Administrator'); assert.equal(data.profile.email, 'admin@example.test')
  assert.deepEqual(data.notifications, { lowStock: true, purchaseOrders: true, userRoles: true, email: false })
  assert.equal((await createAdminSettingsService(session(), 'dark').getSettings()).appearance, 'dark')
})
test('profile validation checks required name, work email and optional phone without asserting a global email uniqueness rule', () => {
  assert.deepEqual(Object.keys(validateProfile({ fullName: '', email: '', phone: '' })).sort(), ['email', 'fullName'])
  for (const email of ['not-an-email', 'missing@domain', 'spaces @example.test', 'x'.repeat(255)]) assert.ok(validateProfile({ ...demoSettings.profile, email }).email)
  assert.ok(validateProfile({ ...demoSettings.profile, fullName: 'x'.repeat(121) }).fullName)
  assert.deepEqual(validateProfile({ ...demoSettings.profile, phone: '' }), {})
  assert.deepEqual(validateProfile({ ...demoSettings.profile, phone: '+94 (11) 234-5678' }), {})
  assert.ok(validateProfile({ ...demoSettings.profile, phone: 'call me' }).phone)
})
test('dirty detection includes profile, every notification and appearance and clears when restored', () => {
  const saved = settings()
  assert.equal(settingsDirty(saved, structuredClone(saved)), false)
  for (const { key } of notificationPreferences) {
    const changed = settings(); changed.notifications[key] = !changed.notifications[key]
    assert.equal(settingsDirty(saved, changed), true)
  }
  const changed = settings(); changed.profile.fullName += ' Updated'; assert.equal(settingsDirty(saved, changed), true)
  changed.profile = { ...saved.profile }; assert.equal(settingsDirty(saved, changed), false)
  changed.appearance = 'system'; assert.equal(settingsDirty(saved, changed), true)
})
test('appearance resolves Light/Dark explicitly and System from the current media preference', () => {
  for (const systemDark of [false, true]) {
    assert.equal(resolveAppearance('light', systemDark), 'light')
    assert.equal(resolveAppearance('dark', systemDark), 'dark')
    assert.equal(resolveAppearance('system', systemDark), systemDark ? 'dark' : 'light')
  }
})
test('demo save trims profile values and commits profile/preferences/appearance together without mutating auth or its input', async () => {
  const identity = session(), original = structuredClone(identity), service = createAdminSettingsService(identity, 'light')
  const input = settings(); input.profile = { fullName: ' Demo Edited Admin ', email: ' edited@example.test ', phone: ' +94 112345678 ' }; input.notifications.email = true; input.appearance = 'system'
  const saved = await service.saveSettings(input)
  assert.equal(saved.profile.fullName, 'Demo Edited Admin'); assert.equal(saved.profile.email, 'edited@example.test')
  assert.equal(saved.profile.phone, '+94 112345678'); assert.equal(saved.notifications.email, true); assert.equal(saved.appearance, 'system')
  assert.equal(input.profile.fullName, ' Demo Edited Admin '); assert.deepEqual(identity, original)
  input.profile.fullName = 'Input mutation'; saved.notifications.email = false
  assert.equal((await service.getSettings()).profile.fullName, 'Demo Edited Admin'); assert.equal((await service.getSettings()).notifications.email, true)
})
test('invalid settings save is atomic and rejects invalid notification or appearance values', async () => {
  const service = createAdminSettingsService(session(), 'light'), before = await service.getSettings(), invalid = settings()
  invalid.profile.email = 'invalid'; invalid.notifications.email = true
  await assert.rejects(service.saveSettings(invalid), SettingsValidationError); assert.deepEqual(await service.getSettings(), before)
  const badAppearance = { ...settings(), appearance: 'unknown' } as AccountSettingsData
  assert.ok(validateSettings(badAppearance).appearance)
  const badNotification = settings(); delete (badNotification.notifications as Partial<typeof badNotification.notifications>).email
  assert.ok(validateSettings(badNotification).notifications)
})
test('password preview validates required fields, configured Identity policy, equality and confirmation without storing input', () => {
  const currentPassword = crypto.randomUUID(), newPassword = `aA1!${crypto.randomUUID()}`
  assert.deepEqual(Object.keys(validatePassword({ currentPassword: '', newPassword: '', confirmPassword: '' })).sort(), ['confirmPassword', 'currentPassword', 'newPassword'])
  assert.ok(validatePassword({ currentPassword, newPassword: 'x', confirmPassword: 'x' }).newPassword)
  assert.ok(validatePassword({ currentPassword, newPassword, confirmPassword: `${newPassword}different` }).confirmPassword)
  assert.ok(validatePassword({ currentPassword: newPassword, newPassword, confirmPassword: newPassword }).newPassword)
  assert.deepEqual(validatePassword({ currentPassword, newPassword, confirmPassword: newPassword }), {})
})
test('password change always reports unsupported in demo and real; it accepts no password argument or success path', async () => {
  const demo = session(), real: RealSession = { ...session(), mode: 'real', accessToken: 'synthetic-test-only-token' }
  for (const identity of [demo, real]) {
    const service = createAdminSettingsService(identity, 'light')
    assert.equal(service.requestPasswordChange.length, 0)
    await assert.rejects(service.requestPasswordChange(), { message: passwordUnavailableMessage })
  }
  assert.deepEqual(await createAdminSettingsService(demo, 'light').getSettings(), settings())
})
test('real settings never expose fictional profile values or claim persistence, and no operation makes a network request', async () => {
  const original = globalThis.fetch; let requests = 0
  globalThis.fetch = async () => { requests++; throw new Error('Network forbidden') }
  try {
    const real: RealSession = { mode: 'real', user: session().user, accessToken: 'synthetic-test-only-token' }, service = createAdminSettingsService(real, 'dark')
    await assert.rejects(service.getSettings(), /No demo fallback in REAL mode/)
    await assert.rejects(service.saveSettings(settings()), /No demo fallback in REAL mode/)
    await assert.rejects(service.requestPasswordChange(), /no password was changed/)
    const demo = createAdminSettingsService(session(), 'light'); await demo.saveSettings(settings())
    assert.equal(requests, 0)
  } finally { globalThis.fetch = original }
})
test('non-Admin settings access is rejected for reads, saves and password requests', async () => {
  for (const role of ['PurchasingManager', 'BranchManager', 'BranchStaff', 'WarehouseManager', 'WarehouseStaff', 'Supplier', '']) {
    const identity = session(); identity.user.roles = role ? [role] : []
    const service = createAdminSettingsService(identity, 'light')
    for (const operation of [() => service.getSettings(), () => service.saveSettings(settings()), () => service.requestPasswordChange()]) await assert.rejects(operation(), /Admin access is required/)
  }
})
test('fresh demo sessions reset settings without changing Products, Users & Roles, or fictional fixtures', async () => {
  const initial = structuredClone(demoSettings), products = await createAdminProductService('demo').getCatalog(), access = await createAdminAccessService('demo').getSnapshot()
  const first = createAdminSettingsService(session(), 'light'), second = createAdminSettingsService(session(), 'light'), input = settings()
  input.profile.fullName = 'Edited'; input.notifications.lowStock = false; await first.saveSettings(input)
  assert.deepEqual(await second.getSettings(), settings()); assert.deepEqual(demoSettings, initial)
  assert.deepEqual(await createAdminProductService('demo').getCatalog(), products)
  assert.deepEqual(await createAdminAccessService('demo').getSnapshot(), access)
})
test('Settings routing preserves all existing destinations and does not create Audit Logs or grant access from a hash', async () => {
  for (const page of ['dashboard', 'users', 'roles', 'products', 'references', 'settings'] as const) assert.equal(parseAdminPage(adminPageHash(page)), page)
  for (const hash of ['#/admin/settings/password', '#/admin/settings?role=Admin', '#/admin/audit-logs/unknown', '#/admin/A09']) assert.equal(parseAdminPage(hash), 'dashboard')
  const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
  assert.match(app, /session && session\.user\.roles\.includes\('Admin'\)/)
  const auth = await readFile(new URL('../src/services/api/authService.ts', import.meta.url), 'utf8')
  assert.match(auth, /checkAdminAccess\(reply\.accessToken\)/)
  assert.ok(app.indexOf("roles.includes('PurchasingManager')") < app.indexOf("roles.includes('Admin')"))
})
test('A04 theme-specific SVGs exist locally at their original dimensions, including 42×24 notification switches', async () => {
  for (const pair of Object.values(adminSettingsAssets)) for (const asset of Object.values(pair)) {
    const file = new URL(`../public${asset.src}`, import.meta.url)
    assert.ok((await stat(file)).size > 0)
    const root = (await readFile(file, 'utf8')).match(/<svg\b[^>]*>/)?.[0] ?? ''
    assert.equal(Number(root.match(/\bwidth="([\d.]+)"/)?.[1]), asset.width)
    assert.equal(Number(root.match(/\bheight="([\d.]+)"/)?.[1]), asset.height)
  }
})
