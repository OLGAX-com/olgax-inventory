import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { productData } from '../src/modules/admin/data/mocks/productData.ts'
import { createAdminProductService } from '../src/modules/admin/services/adminProductService.ts'
import {
  catalogPage,
  emptyProductFilters,
  emptyProductInput,
  filterProducts,
  validateProduct,
  validateVariants,
} from '../src/modules/admin/utils/products.ts'
import { adminPageHash, parseAdminPage } from '../src/modules/admin/utils/access.ts'
import { adminProductAssets } from '../src/modules/admin/assets/productAssets.ts'
import { createAdminAccessService } from '../src/modules/admin/services/adminAccessService.ts'
import { createAdminDashboardService } from '../src/modules/admin/services/adminDashboardService.ts'
import { demoUsers } from '../src/services/mock/data/demoUsers.ts'
import type { ProductInput, VariantInput } from '../src/modules/admin/types/productTypes.ts'
import type { RealSession } from '../src/services/auth.ts'
import { FieldValidationError } from '../src/modules/admin/utils/fieldErrors.ts'

const input = (sku = 'DEMO-NEW'): ProductInput => ({
  ...emptyProductInput,
  name: ' Demo Product ',
  sku,
  categoryId: 'grocery',
  baseUnitId: 'pcs',
})
const variant = (sku = 'DEMO-NEW-250G'): VariantInput => ({
  size: '250 g',
  sku,
  barcode: 'DEMO-BARCODE-NEW',
})

test('A07 fictional records and reference lookups match the five illustrated product/variant totals', () => {
  assert.deepEqual(
    productData.products.map((product) => [product.name, product.variants.length]),
    [
      ['Coffee Beans', 2],
      ['Cleaning Liquid', 1],
      ['Rice Bag', 3],
      ['Snack Pack', 2],
      ['Cooking Oil', 2],
    ],
  )
  const skus = productData.products.flatMap((product) => [
    product.sku,
    ...product.variants.map((item) => item.sku),
  ])
  assert.equal(skus.length, new Set(skus).size)
  for (const product of productData.products) {
    assert.deepEqual(validateProduct(product, productData, product.id), {})
    assert.deepEqual(validateVariants(product.variants, product.sku, productData, product.id), {})
  }
})
test('product search matches names, variant labels, product/variant SKUs and fictional barcodes case insensitively', () => {
  for (const search of [' COFFEE ', 'sku-cof-001', '250 G', 'sku-cof-001-250g', 'demo-cof-1'])
    assert.deepEqual(
      filterProducts(productData.products, search, emptyProductFilters).map(
        (product) => product.id,
      ),
      ['coffee'],
    )
  assert.equal(filterProducts(productData.products, 'unknown', emptyProductFilters).length, 0)
})
test('category, status, and variant filters combine with search and can be reset', () => {
  const data = structuredClone(productData)
  data.products.push({
    ...data.products[0],
    id: 'plain',
    name: 'Plain Coffee',
    sku: 'DEMO-PLAIN',
    status: 'Inactive',
    variants: [],
  })
  assert.equal(
    filterProducts(data.products, 'coffee', {
      categoryId: 'grocery',
      status: 'Inactive',
      variants: 'without',
    })[0].id,
    'plain',
  )
  assert.equal(
    filterProducts(data.products, '', {
      categoryId: 'household',
      status: 'Active',
      variants: 'multiple',
    }).length,
    0,
  )
  assert.equal(
    filterProducts(data.products, '', { ...emptyProductFilters, variants: 'with' }).length,
    5,
  )
  assert.equal(
    filterProducts(data.products, '', { ...emptyProductFilters, variants: 'multiple' }).length,
    4,
  )
  assert.equal(filterProducts(data.products, '', { ...emptyProductFilters }).length, 6)
})
test('selection follows visible rows, preserves an explicit selection, and clamps pagination and empty states', () => {
  const products = [...productData.products, { ...productData.products[0], id: 'sixth' }]
  assert.equal(catalogPage(products, 1, 'rice').selected?.id, 'rice')
  assert.equal(catalogPage(products, 2, 'rice').selected?.id, 'sixth')
  assert.equal(catalogPage(products, 99, null).page, 2)
  assert.equal(catalogPage(products, -1, 'missing').selected?.id, 'coffee')
  assert.deepEqual(catalogPage([], 2, 'coffee'), { page: 1, pages: 1, rows: [], selected: null })
})
test('product validation checks required values, references, status, limits and global case-insensitive SKU uniqueness', () => {
  const required = validateProduct({ ...emptyProductInput }, productData)
  assert.deepEqual(Object.keys(required).sort(), ['baseUnitId', 'categoryId', 'name', 'sku'])
  for (const sku of [' SKU-COF-001 ', 'sku-cof-001-250g', 'bad sku', 'x'.repeat(65)])
    assert.ok(validateProduct(input(sku), productData).sku)
  assert.deepEqual(validateProduct(input(), productData), {})
  const bad = validateProduct(
    {
      ...input(),
      name: 'x'.repeat(121),
      categoryId: 'invalid',
      brandId: 'invalid',
      supplierId: 'invalid',
      baseUnitId: 'invalid',
      status: 'Deleted',
      packaging: 'x'.repeat(81),
    },
    productData,
  )
  assert.equal(Object.keys(bad).length, 7)
})
test('variants reject blank/repeated sizes, product SKUs and variant SKUs globally and within the draft', () => {
  for (const sku of ['SKU-COF-001', 'sku-cof-001-250g', 'DEMO-NEW'])
    assert.ok(validateVariants([variant(sku)], 'DEMO-NEW', productData)['variant-0-sku'])
  assert.ok(
    validateVariants(
      [variant(), { ...variant('demo-new-250g'), size: '1 kg' }],
      'DEMO-NEW',
      productData,
    )['variant-1-sku'],
  )
  assert.ok(
    validateVariants(
      [variant(), { ...variant('DEMO-NEW-2'), size: ' 250 G ' }],
      'DEMO-NEW',
      productData,
    )['variant-1-size'],
  )
  assert.equal(
    Object.keys(
      validateVariants([{ size: '', sku: '', barcode: 'x'.repeat(65) }], 'DEMO-NEW', productData),
    ).length,
    3,
  )
  assert.deepEqual(validateVariants([], 'DEMO-NEW', productData), {})
})
test('demo create/edit/variants are atomic, clone inputs/results, trim fields and allow local inactivation', async () => {
  const service = createAdminProductService('demo'),
    variants = [variant()]
  const saved = await service.createProduct(input(), variants)
  assert.equal(saved.name, 'Demo Product')
  assert.equal(saved.status, 'Active')
  variants[0].size = 'mutated'
  saved.name = 'mutated'
  assert.equal((await service.getCatalog()).products.at(-1)?.name, 'Demo Product')
  assert.equal((await service.getCatalog()).products.at(-1)?.variants[0].size, '250 g')
  const before = await service.getCatalog()
  await assert.rejects(
    service.updateProduct(saved.id, { ...input(), name: 'Should not save' }, [
      variant('SKU-COF-001'),
    ]),
    FieldValidationError,
  )
  assert.deepEqual(await service.getCatalog(), before)
  const edited = await service.updateProduct(
    saved.id,
    { ...input(), name: 'Edited Product', status: 'Inactive' },
    [variant(), { size: '1 kg', sku: 'DEMO-NEW-1KG', barcode: '' }],
  )
  assert.equal(edited.status, 'Inactive')
  assert.equal(edited.variants.length, 2)
  await assert.rejects(service.updateProduct('unknown', input(), []), /no longer exists/)
  await service.updateProduct(saved.id, input(), [])
  assert.equal((await service.getCatalog()).products.at(-1)?.variants.length, 0)
})
test('catalog demo sessions reset independently and do not mutate fixtures, authentication, roles or Dashboard data', async () => {
  const auth = structuredClone(demoUsers),
    access = await createAdminAccessService('demo').getSnapshot(),
    dashboard = await createAdminDashboardService('demo').getDashboard()
  const first = createAdminProductService('demo'),
    second = createAdminProductService('demo')
  await first.createProduct(input(), [])
  const snapshot = await first.getCatalog()
  snapshot.products.length = 0
  snapshot.categories[0].name = 'mutated'
  assert.equal((await first.getCatalog()).products.length, 6)
  assert.deepEqual(await second.getCatalog(), productData)
  assert.deepEqual(await createAdminProductService('demo').getCatalog(), productData)
  assert.deepEqual(await createAdminAccessService('demo').getSnapshot(), access)
  assert.deepEqual(await createAdminDashboardService('demo').getDashboard(), dashboard)
  assert.deepEqual(demoUsers, auth)
})
test('REAL catalog rejects reads and mutations with no network request or demo fallback', async () => {
  const original = globalThis.fetch
  let requests = 0
  globalThis.fetch = async () => {
    requests++
    throw new Error('Network forbidden')
  }
  try {
    const real = createAdminProductService('real')
    for (const operation of [
      () => real.getCatalog(),
      () => real.createProduct(input(), []),
      () => real.updateProduct('coffee', input(), []),
    ])
      await assert.rejects(operation(), /No demo fallback in REAL mode/)
    await createAdminProductService('demo').createProduct(input(), [variant()])
    assert.equal(requests, 0)
  } finally {
    globalThis.fetch = original
  }
})
test('authenticated REAL catalog loads and saves through the backend without a supplier fixture', async () => {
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
    const payload =
      requests.at(-1)?.method === 'POST'
        ? {
            id: 'db-product',
            name: 'Tea',
            sku: 'TEA-1',
            categoryId: 'c1',
            brandId: null,
            baseUnitId: 'u1',
            packaging: '',
            status: 'Active',
            variants: [],
            version: 1,
          }
        : { products: [], categories: [], brands: [], suppliers: [], units: [] }
    return new Response(JSON.stringify(payload), {
      status: requests.at(-1)?.method === 'POST' ? 201 : 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }) as typeof fetch
  try {
    const service = createAdminProductService(session)
    assert.deepEqual((await service.getCatalog()).products, [])
    const saved = await service.createProduct(
      { ...input(), supplierId: 'ignored-demo-supplier' },
      [],
    )
    assert.equal(saved.id, 'db-product')
    assert.equal(requests[0].auth, 'Bearer test-only-token')
    assert.equal(requests[1].url, '/api/admin/products')
    assert.equal(Object.hasOwn(requests[1].body!, 'supplierId'), false)
  } finally {
    globalThis.fetch = original
  }
})
test('Products routing is exact and preserves existing Admin destinations and the A08 handoff', async () => {
  for (const page of ['products', 'references', 'dashboard', 'users', 'roles'] as const)
    assert.equal(parseAdminPage(adminPageHash(page)), page)
  for (const hash of [
    '#/admin/products/unknown',
    '#/admin/products?edit=true',
    '#/admin/categories',
    '#/purchasing/P01',
  ])
    assert.equal(parseAdminPage(hash), 'dashboard')
  const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
  const routeSelection = app.slice(
    app.indexOf(
      "if (session?.mode === 'demo' && session.user.roles.includes('PurchasingManager'))",
    ),
  )
  assert.ok(
    routeSelection.indexOf("roles.includes('PurchasingManager')") <
      routeSelection.indexOf("roles.includes('Admin')"),
  )
  assert.match(app, /session && session\.user\.roles\.includes\('Admin'\)/)
  const auth = await readFile(
    new URL('../src/services/api/authService.ts', import.meta.url),
    'utf8',
  )
  assert.match(auth, /checkAdminAccess\(reply\.accessToken\)/)
})
test('all A07-specific SVG slots have local non-empty exports at their native dimensions', async () => {
  for (const pair of Object.values(adminProductAssets))
    for (const asset of Object.values(pair)) {
      const file = new URL(`../public${asset.src}`, import.meta.url)
      assert.ok((await stat(file)).size > 0)
      const root = (await readFile(file, 'utf8')).match(/<svg\b[^>]*>/)?.[0] ?? ''
      assert.equal(Number(root.match(/\bwidth="([\d.]+)"/)?.[1]), asset.width)
      assert.equal(Number(root.match(/\bheight="([\d.]+)"/)?.[1]), asset.height)
    }
})
