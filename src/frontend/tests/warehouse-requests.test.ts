import assert from 'node:assert/strict'
import test from 'node:test'
import { filterBranchRequests } from '../src/modules/warehouse/components/requests/branchRequestFilter.ts'
import { listDispatches } from '../src/modules/warehouse/components/requests/dispatches.ts'
import {
  draftFromOrder,
  isValidGoodsReceipt,
} from '../src/modules/warehouse/components/requests/goodsReceiptRules.ts'
import { initialRequests } from '../src/modules/warehouse/data/demo/requests.ts'

const request = {
  ...initialRequests[0],
  id: 'BREQ-1',
  branchName: 'Kandy',
  status: 'Pending' as const,
  items: [{ sku: 'SKU-1', name: 'Red Rice', qty: 5 }],
}
const everything = { search: '', branch: 'All', status: 'All' }

test('requests can be searched by number, branch and item', () => {
  for (const search of ['breq-1', 'kandy', 'red rice', ' SKU-1 ']) {
    assert.equal(filterBranchRequests([request], { ...everything, search }).length, 1, search)
  }
  assert.equal(filterBranchRequests([request], { ...everything, search: 'milk' }).length, 0)
  assert.equal(filterBranchRequests([request], { ...everything, status: 'Approved' }).length, 0)
})

test('only dispatched requests are listed as stock sent to branches', () => {
  const dispatched = { ...request, id: 'BREQ-2', status: 'Dispatched' as const }
  const rows = listDispatches([request, dispatched], [])
  assert.deepEqual(
    rows.map((row) => row.ref),
    ['BREQ-2'],
  )
})

const order = {
  id: '1',
  reference: 'PO-1',
  supplierName: 'Supplier A',
  status: 'Issued',
  lines: [
    { productCode: 'SKU-1', productName: 'Rice', orderedQty: 10, receivedQty: 10 },
    { productCode: 'SKU-2', productName: 'Milk', orderedQty: 8, receivedQty: 3 },
  ],
} as Parameters<typeof draftFromOrder>[0]
const emptyDraft = { reference: '', supplierName: '', sku: '', quantity: '' }

test('a goods receipt starts with the first purchase order line that is still open', () => {
  assert.deepEqual(draftFromOrder(order, emptyDraft), {
    reference: 'PO-1',
    supplierName: 'Supplier A',
    sku: 'SKU-2',
    quantity: '5',
  })
})

test('a goods receipt cannot be larger than the outstanding quantity', () => {
  const draft = draftFromOrder(order, emptyDraft)
  assert.equal(isValidGoodsReceipt(draft, order, []), true)
  assert.equal(isValidGoodsReceipt({ ...draft, quantity: '6' }, order, []), false)
  assert.equal(isValidGoodsReceipt({ ...draft, quantity: '1.5' }, order, []), false)
  assert.equal(isValidGoodsReceipt({ ...draft, sku: 'SKU-1', quantity: '1' }, order, []), false)
})

test('without a purchase order the receipt needs an open replenishment request', () => {
  const draft = { reference: 'RPL-1', supplierName: 'Supplier A', sku: 'SKU-1', quantity: '2' }
  assert.equal(isValidGoodsReceipt(draft, undefined, ['RPL-1']), true)
  assert.equal(isValidGoodsReceipt(draft, undefined, []), false)
})
