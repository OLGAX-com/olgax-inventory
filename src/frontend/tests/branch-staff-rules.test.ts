import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  exceptionError,
  exceptionNote,
  findScannedProduct,
  stockRequestError,
  type ExceptionDraft,
} from '../src/modules/branch-staff/services/staffRules.ts'

const draft: ExceptionDraft = {
  type: 'Damaged',
  sku: 'MILK',
  batch: 'M-1',
  quantity: '2',
  shelf: 'Shelf A',
  expiry: '',
  note: 'Two packs are leaking.',
}

test('an exception report needs a product, a quantity, a batch and a message', () => {
  assert.equal(exceptionError(draft), '')
  assert.match(exceptionError({ ...draft, sku: '' }), /Select a branch SKU/)
  for (const quantity of ['', '0', '1.5', '-2', 'abc'])
    assert.match(exceptionError({ ...draft, quantity }), /affected quantity/, quantity)
  assert.match(exceptionError({ ...draft, batch: ' ' }), /Batch and message/)
  assert.match(exceptionError({ ...draft, note: ' ' }), /Batch and message/)
})

test('batch, shelf and expiry date become part of the note', () => {
  assert.equal(
    exceptionNote({ ...draft, expiry: '2026-12-31' }),
    'Batch M-1 · Shelf A: Two packs are leaking. Expiry: 2026-12-31',
  )
  assert.equal(exceptionNote({ ...draft, shelf: '' }), 'Batch M-1 · Two packs are leaking.')
})

test('the whole note must fit into the API limit, not only the message', () => {
  const free = 1000 - exceptionNote({ ...draft, note: '' }).length
  assert.equal(exceptionError({ ...draft, note: 'x'.repeat(free) }), '')
  assert.match(exceptionError({ ...draft, note: 'x'.repeat(free + 1) }), /too long/)
})

test('a stock request needs a product, a whole quantity and a message', () => {
  const request = { sku: 'MILK', quantity: '60', note: 'Running low' }
  assert.equal(stockRequestError(request), '')
  assert.match(stockRequestError({ ...request, sku: '' }), /active SKU/)
  assert.match(stockRequestError({ ...request, quantity: '0' }), /positive whole number/)
  assert.match(stockRequestError({ ...request, note: '' }), /message/)
})

test('a scan finds the product by barcode or SKU, and an empty scan finds nothing', () => {
  const products = [
    { sku: 'TEA', barcode: '' },
    { sku: 'MILK', barcode: '479' },
  ]
  assert.equal(findScannedProduct(products, ' 479 ')?.sku, 'MILK')
  assert.equal(findScannedProduct(products, 'milk')?.sku, 'MILK')
  assert.equal(findScannedProduct(products, ''), undefined)
  assert.equal(findScannedProduct(products, '999'), undefined)
})
