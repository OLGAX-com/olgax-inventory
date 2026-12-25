import assert from 'node:assert/strict'
import test from 'node:test'
import { createRealPurchasingService } from '../src/modules/purchasing/services/realPurchasingService.ts'

test('Purchasing Supplier offers request the selected backend page and retain total metadata', async (t) => {
  let requested = ''
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    requested = url
    return Response.json({ items: [], page: 3, pageSize: 25, total: 74 })
  })
  const result = await createRealPurchasingService('test-only').getSupplierOffers({
    productSkuId: 'sku-1',
    supplierId: 'supplier-2',
    search: 'tea',
    availableOnly: true,
    page: 3,
    pageSize: 25,
  })
  assert.equal(result.page, 3)
  assert.equal(result.pageSize, 25)
  assert.equal(result.total, 74)
  const query = new URL(requested, 'https://example.test').searchParams
  assert.deepEqual(Object.fromEntries(query), {
    productSkuId: 'sku-1',
    supplierId: 'supplier-2',
    search: 'tea',
    availableOnly: 'true',
    page: '3',
    pageSize: '25',
  })
})
