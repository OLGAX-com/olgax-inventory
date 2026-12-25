import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ageFromBirth,
  initialAccount,
  passwordPreviewErrors,
  validateAccount,
} from '../src/modules/purchasing/account/model.ts'
import {
  ACCOUNT_STORAGE_PREFIX,
  createDemoAccountService,
  validPhoto,
} from '../src/modules/purchasing/account/service.ts'
import { parsePurchasingRoute, routeHash } from '../src/modules/purchasing/utils/workspace.ts'

test('Settings defaults to My Profile, supports section links and preserves old Profile bookmarks', () => {
  assert.deepEqual(parsePurchasingRoute('#/purchasing/P10Settings'), { screen: 'P10Settings' })
  assert.deepEqual(parsePurchasingRoute('#/purchasing/P10'), { screen: 'P10Settings' })
  for (const section of ['profile', 'security'] as const) {
    const route = { screen: 'P10Settings' as const, section }
    assert.deepEqual(parsePurchasingRoute(routeHash(route)), route)
  }
  assert.deepEqual(parsePurchasingRoute('#/purchasing/P10Settings?section=unknown'), {
    screen: 'P10Settings',
  })
  assert.deepEqual(parsePurchasingRoute('#/purchasing/P11?section=security'), { screen: 'P11' })
})

function storage() {
  const values = new Map<string, string>([['other-module', 'keep']])
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value)
    },
    removeItem: (key: string) => {
      values.delete(key)
    },
  }
}
test('profile and settings restore one account; login credentials are not stored', () => {
  const store = storage(),
    service = createDemoAccountService('buyer', 'demo.buyer', 'light', store)
  service.save({
    ...service.read().account,
    displayName: 'Fictional Buyer',
    email: 'buyer@example.com',
    theme: 'dark',
  })
  const restored = createDemoAccountService('buyer', 'demo.buyer', 'light', store).read()
  assert.equal(restored.account.displayName, 'Fictional Buyer')
  assert.equal(restored.account.theme, 'dark')
  assert.doesNotMatch(
    store.values.get(ACCOUNT_STORAGE_PREFIX + 'buyer')!,
    /password|token|credential/i,
  )
  assert.equal(
    createDemoAccountService('another', 'demo.other', 'light', store).read().account.username,
    'demo.other',
  )
  service.reset()
  assert.equal(store.values.get('other-module'), 'keep')
  assert.equal(store.values.size, 1)
})
test('corrupt or hostile stored accounts are preserved until an explicit reset', () => {
  for (const raw of [
    'invalid',
    JSON.stringify({ version: 2 }),
    JSON.stringify({
      version: 1,
      account: { ...initialAccount('demo.buyer', 'light'), photo: 'https://remote/image.png' },
    }),
    JSON.stringify({
      version: 1,
      account: { ...initialAccount('demo.buyer', 'light'), password: 'must-not-be-accepted' },
    }),
  ]) {
    const store = storage()
    store.values.set(ACCOUNT_STORAGE_PREFIX + 'buyer', raw)
    const service = createDemoAccountService('buyer', 'demo.buyer', 'light', store)
    assert.ok(service.read().warning)
    service.save(initialAccount('demo.buyer', 'light'))
    assert.equal(store.values.get(ACCOUNT_STORAGE_PREFIX + 'buyer'), raw)
    service.reset()
    assert.equal(service.read().warning, '')
  }
})
test('storage failures warn honestly; reset failures preserve the account', () => {
  const store = {
    getItem: () => null,
    setItem: () => {
      throw new Error('Quota')
    },
    removeItem: () => {
      throw new Error('Denied')
    },
  }
  const service = createDemoAccountService('buyer', 'demo.buyer', 'light', store)
  assert.ok(service.save({ ...service.read().account, displayName: 'In memory' }).warning)
  assert.equal(service.read().account.displayName, 'In memory')
  assert.throws(() => service.reset())
  assert.equal(service.read().account.displayName, 'In memory')
})
test('profile required fields, email, phone, birth date and settings username are validated', () => {
  const account = initialAccount('demo.buyer', 'light')
  assert.equal(validateAccount(account, 'profile').mobile, 'This field is required.')
  assert.deepEqual(validateAccount({ ...account, mobile: '0770000000' }, 'profile'), {})
  assert.ok(
    validateAccount({ ...account, email: 'wrong', dateOfBirth: '2099-01-01' }, 'profile')
      .dateOfBirth,
  )
  assert.ok(validateAccount({ ...account, username: 'bad user' }, 'settings').username)
  assert.equal(ageFromBirth('2000-10-27', new Date('2026-10-26')), '25')
  assert.equal(ageFromBirth('2026-02-30'), '')
  assert.equal(validPhoto('data:image/svg+xml;base64,AA=='), false)
  assert.equal(validPhoto('https://remote/photo.png'), false)
})
test('password preview requires the Figma complexity and confirmation; never changes a credential', () => {
  assert.ok(passwordPreviewErrors('', 'weak', 'other').length >= 3)
  assert.deepEqual(
    passwordPreviewErrors('FictionalCurrent!', 'PreviewOnly!123', 'PreviewOnly!123'),
    [],
  )
  assert.ok(passwordPreviewErrors('PreviewOnly!123', 'PreviewOnly!123', 'PreviewOnly!123').length)
})
