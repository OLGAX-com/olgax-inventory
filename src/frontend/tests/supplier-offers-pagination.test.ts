import assert from 'node:assert/strict'
import test from 'node:test'
import type { RealSession } from '../src/services/auth.ts'
import { supplierApi } from '../src/modules/supplier/services/supplierApi.ts'
import { filterSupplierOffers } from '../src/modules/supplier/services/presentation.ts'
import type { SupplierOffer } from '../src/modules/supplier/types/portal.ts'

const session: RealSession = {
  mode: 'real',
  accessToken: 'test-only',
  user: { id: 'supplier-1', username: 'supplier', roles: ['Supplier'] },
}

test('Supplier offer loader follows the backend page contract beyond the first 100 records', async (t) => {
  const calls: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    calls.push(url)
    const page = Number(new URL(url, 'https://example.test').searchParams.get('page'))
    const items =
      page === 1
        ? Array.from({ length: 100 }, (_, index) => ({ id: `offer-${index}` }))
        : [{ id: 'offer-100' }]
    return Response.json({ items, page, pageSize: 100, total: 101 })
  })
  const offers = await supplierApi(session).loadAllOffers()
  assert.equal(offers.length, 101)
  assert.equal(offers[100].id, 'offer-100')
  assert.deepEqual(calls, [
    '/api/supplier/offers?page=1&pageSize=100',
    '/api/supplier/offers?page=2&pageSize=100',
  ])
})

test('Supplier offer search matches product name and canonical SKU while retaining status filtering', () => {
  const offer = (
    id: string,
    sku: string,
    productName: string,
    status: 'Active' | 'Withdrawn',
    isExpired = false,
  ) =>
    ({
      id,
      sku,
      productName,
      status,
      isExpired,
    }) as SupplierOffer
  const offers = [
    offer('1', 'CANONICAL-TEA-01', 'Ceylon Black Tea', 'Active'),
    offer('2', 'RICE-02', 'White Rice', 'Withdrawn'),
  ]
  assert.deepEqual(
    filterSupplierOffers(offers, 'ceylon black', 'All').map((row) => row.id),
    ['1'],
  )
  assert.deepEqual(
    filterSupplierOffers(offers, 'canonical-tea-01', 'Active').map((row) => row.id),
    ['1'],
  )
  assert.deepEqual(filterSupplierOffers(offers, 'rice', 'Active'), [])
  assert.deepEqual(
    filterSupplierOffers(offers, '', 'Withdrawn').map((row) => row.id),
    ['2'],
  )
})
