import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as element } from 'react'
import { renderToStaticMarkup as render } from 'react-dom/server'
import { tsImport } from 'tsx/esm/api'
import { registerSsrHooks } from './ssr-load-hook.ts'
import type { WarehouseProduct } from '../src/modules/branch/real/branchApi.ts'
import {
  searchProducts,
  selectionError,
  selectable,
} from '../src/modules/branch/services/warehouseProducts.ts'

const tea: WarehouseProduct = {
  stockItemId: 'stock1',
  warehouseId: 'wh',
  skuId: 'sku1',
  sku: 'WH-109',
  productCode: 'M-602',
  barcode: '479000009',
  name: 'Green Tea',
  stockQty: 9,
  status: 'Active',
  category: 'Drinks',
  unit: 'Box',
}
const milk = {
  ...tea,
  stockItemId: 'stock2',
  skuId: null,
  sku: 'WH-204',
  productCode: 'MILK',
  name: 'Milk',
  barcode: '48000',
}
const lines = [tea, milk].map(({ stockItemId, sku, name }) => ({
  stockItemId,
  sku,
  name,
  quantity: 3,
}))

test('inventory search includes the warehouse SKU, master product code, barcode and name', () => {
  for (const term of [' Tea ', 'wh-109', 'M-60', '47900'])
    assert.deepEqual(searchProducts([milk, tea], term), [tea])
  assert.deepEqual(searchProducts([tea], 'coffee'), [])
})

test('multiple valid products are allowed but duplicate, missing, stale and invalid quantities are blocked', () => {
  assert.equal(selectionError(lines, [tea, milk]), '')
  assert.ok(selectionError([...lines, lines[0]], [tea, milk]))
  assert.ok(selectionError(lines, [tea]))
  assert.ok(selectionError(lines, [{ ...tea, stockQty: 2 }, milk]))
  for (const quantity of [0, -1, 0.25, NaN, 10])
    assert.ok(selectionError([{ ...lines[0], quantity }], [tea]))
  for (const status of ['Expired', 'Unavailable', 'Inactive', 'Out of stock']) {
    const item = { ...tea, status }
    assert.equal(selectable(item), false)
    assert.ok(selectionError([lines[0]], [item]))
  }
})

test('picker shows loading, retry, empty inventory and non-selectable rows alongside requested quantities', async (t) => {
  const css = registerSsrHooks()
  t.after(() => css.deregister())
  const { WarehouseProducts } = await tsImport(
    '../src/modules/branch/components/requests/WarehouseProducts.tsx',
    {
      parentURL: import.meta.url,
      tsconfig: './tsconfig.app.json',
    },
  )
  const props = {
    products: [tea, { ...milk, stockQty: 0, status: 'Out of stock' }],
    lines: [lines[0]],
    stocks: new Map([['sku1', 4]]),
    loading: false,
    failure: '',
    reload: () => {},
    update: () => {},
  }
  const display = (patch: object) => render(element(WarehouseProducts, { ...props, ...patch }))
  assert.match(display({ loading: true }), /Loading warehouse/)
  assert.match(display({ failure: 'Service unavailable' }), /Retry.*Service unavailable/)
  assert.match(display({ products: [] }), /No eligible central/)
  const page = display({})
  for (const text of [
    '9 Box',
    'Branch stock 4',
    'Out of stock',
    'Quantity for WH-109',
    'Remove WH-109',
  ])
    assert.ok(page.includes(text))
  assert.match(page, /aria-label="Added WH-109" disabled/)
  assert.match(page, /aria-label="Add WH-204" disabled/)
})
