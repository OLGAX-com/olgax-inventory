import assert from 'node:assert/strict'
import test from 'node:test'
import {
  draftFromScan,
  newProductError,
  toScannedStockItem,
} from '../src/modules/warehouse-staff/components/scan/newProductRules.ts'
import { standardZones } from '../src/modules/warehouse-staff/data/demo/zones.ts'
import {
  identifyDemoProduct,
  identifyProduct,
  isWholeNumber,
  parseScannedPayload,
} from '../src/modules/warehouse-staff/data/stockLookup.ts'
import { initialProducts } from '../src/modules/warehouse-staff/data/demo/products.ts'

const validDraft = {
  ...draftFromScan('4790000456999', standardZones, 'ZONE-C'),
  name: 'Ceylon tea 400g',
}

test('a plain barcode fills the new product form with a suggested SKU', () => {
  assert.equal(validDraft.barcode, '4790000456999')
  assert.equal(validDraft.sku, 'SKU-456999')
  assert.equal(validDraft.zoneCode, 'ZONE-C')
  assert.equal(validDraft.category, 'Grocery & Dry Products')
  assert.equal(newProductError(validDraft), '')
})

test('a QR code with product details fills the form, but only with a known zone', () => {
  const code = JSON.stringify({ barcode: '99', name: ' Milk ', zoneCode: 'zone-d', stockQty: 12 })
  const draft = draftFromScan(code, standardZones, 'ZONE-C')
  assert.deepEqual([draft.name, draft.zoneCode, draft.stockQty], ['Milk', 'ZONE-D', '12'])
  assert.equal(draftFromScan(code, standardZones.slice(0, 1), 'ZONE-C').zoneCode, 'ZONE-A')
})

test('the new product form refuses missing names and wrong numbers', () => {
  assert.match(newProductError({ ...validDraft, name: '  ' }), /required/)
  assert.match(newProductError({ ...validDraft, stockQty: '1.5' }), /stock quantity/)
  assert.match(newProductError({ ...validDraft, stockQty: '' }), /stock quantity/)
  assert.match(newProductError({ ...validDraft, reorderLevel: '-1' }), /Reorder level/)
  assert.match(newProductError({ ...validDraft, unitPrice: '-0.01' }), /Unit price/)
})

test('the saved product has trimmed text, numbers and no empty optional fields', () => {
  const item = toScannedStockItem({ ...validDraft, sku: ' sku-1 ', supplier: ' ', unitPrice: '' })
  assert.equal(item.sku, 'SKU-1')
  assert.equal(item.supplier, undefined)
  assert.equal(item.stockQty, 1)
  assert.equal(item.unitPriceLkr, 0)
})

test('a stock count is a whole number, zero or more', () => {
  assert.ok(isWholeNumber('0') && isWholeNumber('25'))
  assert.ok(
    !isWholeNumber('') && !isWholeNumber(' ') && !isWholeNumber('-1') && !isWholeNumber('2.5'),
  )
})

test('real lookup needs one exact match, demo lookup also accepts a part of the name', () => {
  const [first] = initialProducts
  assert.equal(identifyProduct(initialProducts, first.sku.toLowerCase()), first)
  assert.equal(identifyProduct(initialProducts, first.name.slice(0, 5)), undefined)
  assert.equal(identifyProduct([first, { ...first }], first.sku), undefined)
  assert.equal(identifyDemoProduct(initialProducts, 'keeri samba')?.sku, 'SKU-R25')
  assert.equal(identifyDemoProduct(initialProducts, ' '), undefined)
})

test('broken JSON in a QR code is treated as a normal code', () => {
  assert.equal(parseScannedPayload('{broken}').barcode, '{broken}')
  assert.equal(parseScannedPayload('  ').lookupCode, '')
})
