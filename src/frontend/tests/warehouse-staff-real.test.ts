import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { warehouseService as api } from '../src/services/api/warehouseService.ts'
import { identifyProduct } from '../src/modules/warehouse-staff/data/stockLookup.ts'
import type { WarehouseProduct } from '../src/modules/warehouse-staff/data/warehouseStaffStore.ts'

test('Staff scanning rejects unknown, partial and ambiguous identifiers without selecting the first row', () => {
  const first = { sku: 'A-1', barcode: '0001', name: 'First' } as WarehouseProduct
  const next = { sku: 'A-10', barcode: '0002', name: 'Next' } as WarehouseProduct
  const items = [first, next]
  assert.equal(identifyProduct(items, ' a-10 '), next)
  assert.equal(identifyProduct(items, '0001'), first)
  for (const invalid of ['', '  ', 'First', 'A-', '1', '000', 'unknown']) assert.equal(identifyProduct(items, invalid), undefined)
  assert.equal(identifyProduct([...items, { ...next, barcode: first.barcode }], '0001'), undefined)
  assert.equal(identifyProduct([], 'A-1'), undefined)
})

test('Staff sends the actual barcode and total picked quantity through the shared warehouse service', async t => {
  const token = randomUUID()
  const calls: [string, unknown][] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer ' + token)
    assert.equal(init.method, 'POST')
    calls.push([url.replace('/api/warehouse/picking-tasks/P%2F1/', ''), init.body ? JSON.parse(String(init.body)) : null])
    return new Response(null, { status: 204 })
  })
  await api.startPickingTask(token, 'P/1')
  await api.confirmPickedQty(token, 'P/1', 3, '0045')
  await api.reportPickingDiscrepancy(token, 'P/1', 'Missing item')
  await api.startPackingTask(token, 'P/1')
  await api.completePackingTask(token, 'P/1')
  assert.deepEqual(calls, [
    ['start', null], ['confirm-qty', { pickedQty: 3, barcode: '0045' }],
    ['discrepancy', { note: 'Missing item' }], ['start-packing', null], ['complete-packing', null],
  ])
})

test('Manager assignment is keyed to username and the existing manager confirmation remains compatible', async t => {
  const bodies: unknown[] = []
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)))
    return new Response(null, { status: 204 })
  })
  await api.assignPickingStaff(randomUUID(), 'T', '@operator')
  await api.confirmPickedQty(randomUUID(), 'T', 2)
  assert.deepEqual(bodies, [{ staffName: '@operator' }, { pickedQty: 2 }])
})
