import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { locationData } from '../src/modules/admin/data/mocks/locationData.ts'
import { adminLocationAssets } from '../src/modules/admin/assets/locationAssets.ts'
import { createAdminLocationService } from '../src/modules/admin/services/adminLocationService.ts'
import {
  availableParents,
  emptyLocationInput,
  isDescendant,
  locationCounts,
  locationInput,
  nextLocationCode,
  validateLocation,
} from '../src/modules/admin/utils/locations.ts'
import { adminPageHash, parseAdminPage } from '../src/modules/admin/utils/access.ts'
import type { LocationInput } from '../src/modules/admin/types/locationTypes.ts'
import type { DemoSession, RealSession } from '../src/services/auth.ts'
import { productData } from '../src/modules/admin/data/mocks/productData.ts'
import { accessData } from '../src/modules/admin/data/mocks/accessData.ts'
import { FieldValidationError } from '../src/modules/admin/utils/fieldErrors.ts'

const session: DemoSession = {
  mode: 'demo',
  user: { id: 'test-admin', username: 'fixture', roles: ['Admin'] },
}
const input = (name = ' Demo New Branch '): LocationInput => ({
  ...emptyLocationInput,
  name,
  type: 'Branch',
})

test('A06 fixtures derive three active branches and one independent active warehouse; storage and planned records are excluded', () => {
  assert.equal(locationData.length, 6)
  assert.deepEqual(locationCounts(locationData), { branches: 3, warehouses: 1, activeLocations: 4 })
  assert.equal(locationData.find((record) => record.type === 'Storage')?.parentId, 'demo-branch-01')
  for (const record of locationData)
    assert.deepEqual(validateLocation(locationInput(record), locationData, record.id), {})
})
test('location routes round-trip exactly and reject unknown paths without changing other Admin routes', () => {
  for (const page of ['dashboard', 'users', 'roles', 'products', 'references', 'branches'] as const)
    assert.equal(parseAdminPage(adminPageHash(page)), page)
  for (const hash of [
    '#/admin/branches/unknown',
    '#/admin/branches?admin=true',
    '#/admin/Branches',
  ])
    assert.equal(parseAdminPage(hash), 'dashboard')
})
test('location validation enforces required fields, supported types/statuses, lengths and case/space insensitive unique names/codes', () => {
  assert.deepEqual(Object.keys(validateLocation(emptyLocationInput, locationData)).sort(), [
    'name',
    'type',
  ])
  assert.ok(validateLocation(input(' branch   01 '), locationData).name)
  assert.ok(validateLocation({ ...input(), code: ' br-001 ' }, locationData).code)
  assert.ok(validateLocation({ ...input(), code: 'bad code' }, locationData).code)
  const errors = validateLocation(
    { ...input('x'.repeat(121)), type: 'Supplier', status: 'Inactive', address: 'x'.repeat(301) },
    locationData,
  )
  assert.deepEqual(Object.keys(errors).sort(), ['address', 'name', 'status', 'type'])
  assert.deepEqual(validateLocation(input(), locationData), {})
})
test('parents reject self/circular/missing/storage links, invalid storage parents, and active children of planned parents', () => {
  const record = locationData[1]
  for (const parentId of [record.id, 'missing', 'demo-storage'])
    assert.ok(
      validateLocation({ ...locationInput(record), parentId }, locationData, record.id).parentId,
    )
  const nested = structuredClone(locationData)
  nested[2].parentId = record.id
  assert.ok(isDescendant(nested, nested[2].id, record.id))
  assert.ok(
    validateLocation({ ...locationInput(record), parentId: nested[2].id }, nested, record.id)
      .parentId,
  )
  assert.ok(validateLocation({ ...input(), type: 'Storage' }, locationData).parentId)
  assert.ok(
    validateLocation({ ...input(), type: 'Storage', parentId: 'demo-central' }, locationData)
      .parentId,
  )
  assert.ok(
    validateLocation({ ...input(), status: 'Active', parentId: 'demo-overflow' }, locationData)
      .parentId,
  )
  assert.ok(
    !availableParents(locationData, locationInput(record), record.id).some(
      (item) => item.id === 'demo-storage' || item.id === record.id,
    ),
  )
  assert.deepEqual(
    validateLocation(
      { ...input(), type: 'Storage', parentId: record.id, status: 'Active' },
      locationData,
    ),
    {},
  )
  const corrupt = structuredClone(locationData)
  corrupt[0].parentId = corrupt[2].id
  corrupt[2].parentId = corrupt[0].id
  assert.equal(
    isDescendant(corrupt, corrupt[0].id, 'missing'),
    true,
    'cycle guard terminates on malformed input',
  )
})
test('editing protects hierarchy and cannot bypass the review-only deactivation boundary', () => {
  const branch = locationData[1]
  for (const type of ['Storage', 'Warehouse'])
    assert.ok(validateLocation({ ...locationInput(branch), type }, locationData, branch.id).type)
  assert.ok(
    validateLocation({ ...locationInput(branch), status: 'Planned' }, locationData, branch.id)
      .status,
  )
})
test('generated codes skip all existing codes; explicit duplicate code mutations fail atomically', async () => {
  assert.equal(nextLocationCode('Branch', locationData), 'BR-003')
  assert.equal(nextLocationCode('Warehouse', locationData), 'WH-003')
  const service = createAdminLocationService(session),
    before = await service.getLocations()
  await assert.rejects(service.createLocation({ ...input(), code: 'wh-001' }), FieldValidationError)
  await assert.rejects(
    service.updateLocation(before[0].id, {
      ...locationInput(before[0]),
      code: 'br-001',
      name: 'Not partially saved',
    }),
    FieldValidationError,
  )
  assert.deepEqual(await service.getLocations(), before)
})
test('local create/edit/parent assignment and demo status updates keep records and counts coherent', async () => {
  const service = createAdminLocationService(session)
  const branch = await service.createLocation(input())
  assert.equal(branch.name, 'Demo New Branch')
  assert.equal(branch.code, 'BR-003')
  assert.equal(branch.status, 'Planned')
  let records = await service.getLocations()
  assert.deepEqual(locationCounts(records), locationCounts(locationData))
  await service.updateLocation(branch.id, {
    ...locationInput(branch),
    status: 'Active',
    name: 'Edited Demo Branch',
  })
  records = await service.getLocations()
  assert.equal(locationCounts(records).branches, 4)
  const storage = await service.createLocation({
    ...input('New Storage'),
    type: 'Storage',
    parentId: branch.id,
    status: 'Active',
  })
  assert.equal(locationCounts(await service.getLocations()).warehouses, 1)
  await service.updateLocation(storage.id, {
    ...locationInput(storage),
    parentId: 'demo-branch-02',
  })
  assert.equal(
    (await service.getLocations()).find((record) => record.id === storage.id)?.parentId,
    'demo-branch-02',
  )
  const warehouse = await service.createLocation({
    ...input('Nested Warehouse'),
    type: 'Warehouse',
    status: 'Active',
    parentId: branch.id,
  })
  assert.equal(
    locationCounts(await service.getLocations()).warehouses,
    1,
    'only independent active warehouses count',
  )
  await service.updateLocation(warehouse.id, { ...locationInput(warehouse), parentId: '' })
  assert.equal(locationCounts(await service.getLocations()).warehouses, 2)
})
test('details and review results are isolated copies; review never changes status or invents backend checks', async () => {
  const service = createAdminLocationService(session),
    before = await service.getLocations()
  for (const location of before) {
    const review = await service.reviewDeactivation(location.id)
    assert.deepEqual(
      review.checks.map((check) => check.label),
      ['Active stock', 'Open requests', 'Assigned staff'],
    )
    assert.ok(review.checks.every((check) => check.state === 'Unavailable'))
    assert.match(review.message, /No location was deactivated/)
  }
  assert.deepEqual(await service.getLocations(), before)
  before[0].name = 'tamper'
  assert.notEqual((await service.getLocations())[0].name, 'tamper')
  await assert.rejects(service.reviewDeactivation('missing'), /no longer exists/)
  await assert.rejects(service.updateLocation('missing', input()), /no longer exists/)
})
test('demo service stays in memory, fresh workspaces reset and unrelated authentication/access/catalog fixtures stay intact', async () => {
  const originals = structuredClone({ locationData, productData, accessData, session }),
    service = createAdminLocationService(session)
  const draft = input()
  await service.createLocation(draft)
  draft.name = 'Mutated input'
  await service.updateLocation('demo-hq', {
    ...locationInput(locationData[0]),
    address: 'Fictional test address',
  })
  assert.equal((await service.getLocations()).length, 7)
  assert.deepEqual(await createAdminLocationService(session).getLocations(), locationData)
  assert.deepEqual({ locationData, productData, accessData, session }, originals)
})
test('REAL locations use authenticated APIs, retain concurrency versions and do not use demo fixtures', async () => {
  const real: RealSession = { ...session, mode: 'real', accessToken: 'test-only-token' },
    service = createAdminLocationService(real)
  const requests: { url: string; method: string; body?: unknown }[] = [],
    originalFetch = globalThis.fetch
  const record = {
    id: 'db-branch',
    code: 'BR-001',
    name: 'Live branch',
    type: 'Branch',
    status: 'Active',
    parentId: null,
    address: '',
    description: '',
    version: 1,
  }
  globalThis.fetch = (async (input, init = {}) => {
    requests.push({
      url: String(input),
      method: init.method ?? 'GET',
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    })
    const method = requests.at(-1)?.method
    return new Response(
      JSON.stringify(
        method === 'GET'
          ? [record]
          : method === 'PUT'
            ? { ...record, name: 'Edited branch', version: 2 }
            : record,
      ),
      { status: method === 'POST' ? 201 : 200, headers: { 'Content-Type': 'application/json' } },
    )
  }) as typeof fetch
  try {
    assert.equal((await service.getLocations())[0].id, 'db-branch')
    await service.createLocation(input())
    await service.updateLocation('db-branch', input())
    await service.reviewDeactivation('db-branch')
    assert.deepEqual(
      requests.map((item) => item.method),
      ['GET', 'POST', 'PUT', 'POST'],
    )
    assert.equal((requests[2].body as { version: number }).version, 1)
    assert.ok(requests.every((item) => item.url.startsWith('/api/admin/locations')))
  } finally {
    globalThis.fetch = originalFetch
  }
})
test('every non-Admin role is denied by the location service in both modes', async () => {
  for (const role of [
    'PurchasingManager',
    'BranchManager',
    'BranchStaff',
    'WarehouseManager',
    'WarehouseStaff',
    'Supplier',
  ]) {
    for (const mode of ['demo', 'real'] as const) {
      const service = createAdminLocationService({
        ...session,
        mode,
        accessToken: 'test-only-token',
        user: { ...session.user, roles: [role] },
      })
      for (const action of [
        () => service.getLocations(),
        () => service.createLocation(input()),
        () => service.updateLocation('demo-hq', input()),
        () => service.reviewDeactivation('demo-hq'),
      ])
        await assert.rejects(action(), /Admin access is required/)
    }
  }
})
test('all ten A06 theme SVG exports exist, are nonempty and retain their native geometry', async () => {
  for (const pair of Object.values(adminLocationAssets))
    for (const asset of Object.values(pair)) {
      const url = new URL(`../public${asset.src}`, import.meta.url),
        svg = await readFile(url, 'utf8')
      assert.ok((await stat(url)).size > 100)
      assert.match(svg, new RegExp(`width="${asset.width}"`))
      assert.match(svg, new RegExp(`height="${asset.height}"`))
    }
})
