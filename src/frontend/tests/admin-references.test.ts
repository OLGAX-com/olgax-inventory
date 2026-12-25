import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { productData } from '../src/modules/admin/data/mocks/productData.ts'
import { createAdminProductService } from '../src/modules/admin/services/adminProductService.ts'
import {
  emptyReferenceInput,
  linkedProducts,
  referenceInput,
  searchReferences,
  validateReference,
} from '../src/modules/admin/utils/references.ts'
import { emptyProductInput, validateProduct } from '../src/modules/admin/utils/products.ts'
import { parseAdminPage, adminPageHash } from '../src/modules/admin/utils/access.ts'
import { adminReferenceAssets } from '../src/modules/admin/assets/referenceAssets.ts'
import { demoUsers } from '../src/services/mock/data/demoUsers.ts'
import { createAdminAccessService } from '../src/modules/admin/services/adminAccessService.ts'
import type { ReferenceInput, ReferenceKind } from '../src/modules/admin/types/referenceTypes.ts'
import type { RealSession } from '../src/services/auth.ts'
import { FieldValidationError } from '../src/modules/admin/utils/fieldErrors.ts'

const kinds: ReferenceKind[] = ['categories', 'brands', 'units']
const input = (
  kind: ReferenceKind,
  name = ' Demo Reference ',
  code = ' NEW-001 ',
): ReferenceInput => ({
  ...emptyReferenceInput,
  name,
  code,
  ...(kind === 'units'
    ? { measurementType: 'Weight', conversion: '1 example unit = 100 g' }
    : { description: ' Fictional reference ' }),
})

test('A08 illustrated records come first, existing A07 references stay intact and all links resolve', () => {
  assert.deepEqual(
    productData.categories.slice(0, 4).map((item) => item.name),
    ['Grocery', 'Household', 'Personal Care', 'Beverages'],
  )
  assert.deepEqual(
    productData.brands.slice(0, 4).map((item) => item.name),
    ['Brand Alpha', 'Brand Beta', 'Brand Gamma', 'Unbranded'],
  )
  assert.deepEqual(
    productData.units.slice(0, 4).map((item) => item.name),
    ['Each', 'Kilogram', 'Litre', 'Pack'],
  )
  assert.ok(productData.categories.some((item) => item.id === 'snacks'))
  assert.ok(productData.brands.some((item) => item.id === 'demo-harvest'))
  for (const product of productData.products)
    assert.deepEqual(validateProduct(product, productData, product.id), {})
})
test('independent reference searches match trimmed case-insensitive name/code/status/type/conversion and empty states', () => {
  assert.equal(searchReferences(productData.categories, ' grocery ')[0].id, 'grocery')
  assert.equal(searchReferences(productData.brands, 'br-003')[0].id, 'gamma')
  assert.equal(searchReferences(productData.units, 'kilogram')[0].id, 'kg')
  assert.equal(searchReferences(productData.units, '1,000 g')[0].id, 'kg')
  assert.equal(searchReferences(productData.units, 'volume')[0].id, 'L')
  assert.equal(searchReferences(productData.brands, 'no-match').length, 0)
})
test('all reference forms validate required fields and duplicate names/codes including inactive records and whitespace/case differences', () => {
  for (const kind of kinds) {
    const first = productData[kind][0]
    assert.ok(validateReference(kind, emptyReferenceInput, productData).name)
    assert.ok(validateReference(kind, emptyReferenceInput, productData).code)
    assert.ok(
      validateReference(
        kind,
        input(kind, ` ${first.name.toUpperCase().replaceAll(' ', '   ')} `),
        productData,
      ).name,
    )
    assert.ok(
      validateReference(kind, input(kind, 'Unique', ` ${first.code.toLowerCase()} `), productData)
        .code,
    )
    const clone = structuredClone(productData)
    clone[kind][0].status = 'Inactive'
    assert.ok(validateReference(kind, input(kind, first.name, first.code), clone).name)
    assert.deepEqual(validateReference(kind, referenceInput(first), productData, first.id), {})
    assert.deepEqual(validateReference(kind, input(kind), productData), {})
  }
})
test('reference validation enforces field limits, valid status and measurement types; conversions are optional descriptive notes', () => {
  for (const kind of kinds) {
    const invalid = validateReference(
      kind,
      {
        ...input(kind),
        name: 'x'.repeat(121),
        code: 'bad code',
        description: 'x'.repeat(301),
        status: 'Deleted',
      },
      productData,
    )
    assert.deepEqual(Object.keys(invalid).sort(), ['code', 'description', 'name', 'status'])
  }
  assert.ok(
    validateReference('units', { ...input('units'), measurementType: '' }, productData)
      .measurementType,
  )
  assert.ok(
    validateReference('units', { ...input('units'), conversion: 'a\nb' }, productData).conversion,
  )
  assert.ok(
    validateReference('units', { ...input('units'), conversion: 'x'.repeat(161) }, productData)
      .conversion,
  )
  assert.deepEqual(
    validateReference('units', { ...input('units'), conversion: '' }, productData),
    {},
  )
})
test('linked-product counts include inactive products and protect deactivation through both edit and status methods', async () => {
  const service = createAdminProductService('demo')
  assert.equal(linkedProducts(productData, 'categories', 'grocery').length, 3)
  assert.equal(linkedProducts(productData, 'brands', 'demo-harvest').length, 3)
  assert.equal(linkedProducts(productData, 'units', 'kg').length, 2)
  for (const [kind, id] of [
    ['categories', 'grocery'],
    ['brands', 'demo-harvest'],
    ['units', 'kg'],
  ] as const) {
    const before = await service.getCatalog(),
      record = before[kind].find((item) => item.id === id)!
    await assert.rejects(service.setReferenceStatus(kind, id, 'Inactive'), FieldValidationError)
    await assert.rejects(
      service.updateReference(kind, id, {
        ...referenceInput(record),
        name: 'Must not partially save',
        status: 'Inactive',
      }),
      FieldValidationError,
    )
    assert.deepEqual(await service.getCatalog(), before)
  }
  const data = await service.getCatalog(),
    cleaner = data.products.find((item) => item.id === 'cleaner')!
  await service.updateProduct(cleaner.id, { ...cleaner, status: 'Inactive' }, cleaner.variants)
  await assert.rejects(
    service.setReferenceStatus('categories', 'household', 'Inactive'),
    FieldValidationError,
  )
})
test('reference edits retain stable IDs and product links; linked units block measurement-type changes', async () => {
  const service = createAdminProductService('demo'),
    before = await service.getCatalog(),
    category = before.categories[0]
  await service.updateReference('categories', category.id, {
    ...referenceInput(category),
    name: 'Grocery Updated',
    code: 'CAT-UPDATED',
  })
  const after = await service.getCatalog()
  assert.equal(after.products[0].categoryId, category.id)
  assert.equal(linkedProducts(after, 'categories', category.id).length, 3)
  const unit = before.units.find((item) => item.id === 'kg')!
  await assert.rejects(
    service.updateReference('units', unit.id, {
      ...referenceInput(unit),
      measurementType: 'Volume',
    }),
    FieldValidationError,
  )
  await service.updateReference('units', unit.id, {
    ...referenceInput(unit),
    conversion: 'Demo conversion note updated',
  })
  assert.deepEqual((await service.getCatalog()).products, before.products)
})
test('demo add/edit/activate/deactivate share the A07 snapshot and reject inactive reference assignment', async () => {
  const service = createAdminProductService('demo')
  for (const kind of kinds) {
    const record = await service.createReference(kind, input(kind)),
      id = record.id
    record.name = 'Mutated result'
    assert.equal((await service.getCatalog())[kind].at(-1)?.name, 'Demo Reference')
    await service.updateReference(kind, id, { ...input(kind), name: 'Edited Reference' })
    await service.setReferenceStatus(kind, id, 'Inactive')
    const data = await service.getCatalog()
    const product = {
      ...emptyProductInput,
      name: 'Example',
      sku: `DEMO-${kind}`,
      categoryId: 'grocery',
      baseUnitId: 'pcs',
      [kind === 'categories' ? 'categoryId' : kind === 'brands' ? 'brandId' : 'baseUnitId']: id,
    }
    assert.ok(Object.keys(validateProduct(product, data)).length > 0)
    await assert.rejects(service.createProduct(product, []))
    await service.setReferenceStatus(kind, id, 'Active')
    const created = await service.createProduct(product, [])
    assert.equal(linkedProducts(await service.getCatalog(), kind, id)[0].id, created.id)
    await assert.rejects(service.setReferenceStatus(kind, id, 'Inactive'), FieldValidationError)
  }
})
test('unused references can be deactivated after product reassignment; no records are deleted', async () => {
  const service = createAdminProductService('demo'),
    alternative = await service.createReference('categories', input('categories'))
  const before = await service.getCatalog()
  for (const product of linkedProducts(before, 'categories', 'grocery'))
    await service.updateProduct(
      product.id,
      { ...product, categoryId: alternative.id },
      product.variants,
    )
  await service.setReferenceStatus('categories', 'grocery', 'Inactive')
  const after = await service.getCatalog()
  assert.equal(after.categories.find((item) => item.id === 'grocery')?.status, 'Inactive')
  assert.equal(after.products.length, before.products.length)
  await assert.rejects(
    service.updateReference('brands', 'unknown', input('brands')),
    /no longer exists/,
  )
})
test('reference changes are isolated per demo session and reset without changing auth, fixtures or other Admin data', async () => {
  const initial = structuredClone(productData),
    users = structuredClone(demoUsers),
    access = await createAdminAccessService('demo').getSnapshot()
  const service = createAdminProductService('demo'),
    other = createAdminProductService('demo')
  await service.createReference('units', input('units'))
  const snapshot = await service.getCatalog()
  snapshot.units.length = 0
  assert.equal((await service.getCatalog()).units.length, initial.units.length + 1)
  assert.deepEqual(await other.getCatalog(), initial)
  assert.deepEqual(await createAdminProductService('demo').getCatalog(), initial)
  assert.deepEqual(productData, initial)
  assert.deepEqual(demoUsers, users)
  assert.deepEqual(await createAdminAccessService('demo').getSnapshot(), access)
})
test('all real reference methods reject explicitly without network activity or demo fallback', async () => {
  const original = globalThis.fetch
  let requests = 0
  globalThis.fetch = async () => {
    requests++
    throw new Error('Network forbidden')
  }
  try {
    const real = createAdminProductService('real')
    for (const kind of kinds)
      for (const operation of [
        () => real.createReference(kind, input(kind)),
        () => real.updateReference(kind, 'grocery', input(kind)),
        () => real.setReferenceStatus(kind, 'grocery', 'Inactive'),
      ])
        await assert.rejects(operation(), /No demo fallback in REAL mode/)
    await assert.rejects(real.getCatalog(), /No demo fallback in REAL mode/)
    assert.equal(requests, 0)
  } finally {
    globalThis.fetch = original
  }
})
test('authenticated REAL reference methods call Admin APIs and honor session expiry', async () => {
  const session: RealSession = {
    mode: 'real',
    accessToken: 'test-only-token',
    user: { id: 'admin-id', username: 'admin', roles: ['Admin'] },
  }
  const original = globalThis.fetch,
    requests: {
      url: string
      method: string
      auth: string | null
      body?: Record<string, unknown>
    }[] = []
  globalThis.fetch = (async (url, init = {}) => {
    requests.push({
      url: String(url),
      method: init.method ?? 'GET',
      auth: new Headers(init.headers).get('Authorization'),
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    })
    const method = requests.at(-1)!.method
    const payload =
      method === 'POST' || method === 'PUT'
        ? {
            id: 'db-ref',
            name: 'Food',
            code: 'FOOD',
            description: '',
            status: 'Active',
            version: 1,
          }
        : method === 'GET'
          ? { products: [], categories: [], brands: [], suppliers: [], units: [] }
          : null
    return new Response(payload ? JSON.stringify(payload) : null, {
      status: method === 'POST' ? 201 : method === 'PATCH' ? 204 : 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }) as typeof fetch
  try {
    const service = createAdminProductService(session),
      ref = await service.createReference('categories', input('categories'))
    await service.updateReference('categories', ref.id, input('categories'))
    await service.setReferenceStatus('categories', ref.id, 'Inactive')
    assert.equal(requests[0].url, '/api/admin/references/categories')
    assert.equal((requests[1].body as { version: number }).version, 1)
    assert.ok(requests.every((request) => request.auth === 'Bearer test-only-token'))
    let rejected = false
    globalThis.fetch = (async () => new Response(null, { status: 401 })) as typeof fetch
    const expired = createAdminProductService(session, () => {
      rejected = true
    })
    await assert.rejects(expired.getCatalog(), /session has expired/i)
    assert.equal(rejected, true)
  } finally {
    globalThis.fetch = original
  }
})
test('A08 exact routing preserves every existing Admin destination and rejects unknown suffixes', () => {
  for (const page of ['dashboard', 'users', 'roles', 'products', 'references'] as const)
    assert.equal(parseAdminPage(adminPageHash(page)), page)
  for (const hash of [
    '#/admin/references/edit',
    '#/admin/references?kind=units',
    '#/supplier/references',
    '#/admin/categories',
  ])
    assert.equal(parseAdminPage(hash), 'dashboard')
})
test('all A08-specific static SVG slots have local non-empty exports and their native Figma dimensions', async () => {
  for (const pair of Object.values(adminReferenceAssets))
    for (const asset of Object.values(pair)) {
      const file = new URL(`../public${asset.src}`, import.meta.url)
      assert.ok((await stat(file)).size > 0)
      const root = (await readFile(file, 'utf8')).match(/<svg\b[^>]*>/)?.[0] ?? ''
      assert.equal(Number(root.match(/\bwidth="([\d.]+)"/)?.[1]), asset.width)
      assert.equal(Number(root.match(/\bheight="([\d.]+)"/)?.[1]), asset.height)
    }
})
