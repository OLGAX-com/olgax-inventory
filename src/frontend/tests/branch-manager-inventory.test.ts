import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { tsImport } from 'tsx/esm/api'
import { registerSsrHooks } from './ssr-load-hook.ts'
import {
  branchInventory, filterInventory, inventoryCsvRows, inventoryPage, stockCounts, stockStatus,
} from '../src/modules/branch/data/branchInventory.ts'
import type { CatalogItem, Workspace } from '../src/modules/branch/real/branchApi.ts'

const catalog: CatalogItem[] = [
  { id: 'a', sku: 'TF-1', name: 'Green tea', category: 'Drinks', barcode: '001234', status: 'Active' },
  { id: 'b', sku: 'TF-2', name: 'Tea, black', category: 'Drinks', barcode: null, status: 'Active' },
  { id: 'c', sku: 'F-3', name: 'Tea biscuits', category: 'Food', barcode: null, status: 'Active' },
  { id: 'd', sku: 'F-4', name: 'Catalog only', category: 'Grains', barcode: null, status: 'Active' },
]
const stocks = [
  { skuId: 'b', quantity: 4, threshold: 4, version: '1' },
  { skuId: 'c', quantity: 0, threshold: 2, version: '2' },
  { skuId: 'a', quantity: 4, threshold: 3, version: '3' },
]
const items = branchInventory({ catalog, stocks })

test('stock status uses each SKU threshold, including both boundaries and a zero threshold', () => {
  assert.equal(stockStatus({ quantity: 0, threshold: 0 }), 'Out of Stock')
  assert.equal(stockStatus({ quantity: 1, threshold: 0 }), 'In Stock')
  assert.equal(stockStatus({ quantity: 2, threshold: 4 }), 'Low Stock')
  assert.deepEqual(items.map(item => item.stockStatus), ['Low Stock', 'Out of Stock', 'In Stock'])
  assert.deepEqual(stockCounts(items), { 'In Stock': 1, 'Low Stock': 1, 'Out of Stock': 1 })
})

test('only recorded branch SKUs join the catalog, by id, even when records are out of order or missing', () => {
  assert.deepEqual(items.map(item => item.sku), ['TF-2', 'F-3', 'TF-1'])
  assert.equal(items[2].barcode, '001234')
  assert.equal(items[0].threshold, 4)
  assert.deepEqual(branchInventory({ catalog, stocks: [] }), [])
  assert.deepEqual(branchInventory({ catalog: [], stocks }), [])
  const otherBranch = branchInventory({ catalog, stocks: [{ ...stocks[0], skuId: 'd', quantity: 88 }] })
  assert.deepEqual(otherBranch.map(item => item.sku), ['F-4'])
  assert.equal(items.some(item => item.quantity === 88), false)
})

test('search by name, SKU and category combines with both filters without changing totals', () => {
  const all = { search: '', category: '', status: '' } as const
  assert.deepEqual(filterInventory(items, { ...all, search: '  GrEEn ' }), [items[2]])
  assert.deepEqual(filterInventory(items, { ...all, search: 'tf-2' }), [items[0]])
  assert.deepEqual(filterInventory(items, { ...all, search: 'drink' }), [items[0], items[2]])
  assert.deepEqual(filterInventory(items, { search: 'tea', category: 'Drinks', status: 'Low Stock' }), [items[0]])
  assert.deepEqual(filterInventory(items, { search: 'tea', category: 'Food', status: 'Low Stock' }), [])
  assert.deepEqual(filterInventory(items, all), items)
  assert.equal(items.length, 3)
})

test('pagination clamps to remaining records and CSV includes every match with the actual threshold', () => {
  const filtered = filterInventory(items, { search: 'tea', category: 'Drinks', status: '' })
  assert.deepEqual(inventoryPage(filtered, 8, 1), { current: 2, pages: 2, offset: 1, rows: [items[2]] })
  assert.deepEqual(inventoryPage([], 2, 8), { current: 1, pages: 1, offset: 0, rows: [] })
  assert.deepEqual(inventoryCsvRows(filtered).slice(1), [
    ['Tea, black', 'Drinks', 'TF-2', 4, 4, 'Low Stock'],
    ['Green tea', 'Drinks', 'TF-1', 4, 3, 'In Stock'],
  ])
  const escaped = inventoryCsvRows([{ ...items[0], name: ' =2+2', category: '@sum', sku: '+5' }])
  assert.deepEqual(escaped[1].slice(0, 3), ["' =2+2", "'@sum", "'+5"])
})

test('real inventory renders the assigned branch, zero totals and an empty state without demo fallback', async t => {
  const hooks = registerSsrHooks()
  t.after(() => hooks.deregister())
  const { InventoryPage } = await tsImport('../src/modules/branch/pages/InventoryPage.tsx',
    { parentURL: import.meta.url, tsconfig: './tsconfig.app.json' })
  const workspace: Workspace = {
    member: { locationId: 'id', code: 'B', name: 'Assigned branch', address: '', fullName: null,
      theme: 'light', notificationsReadUtc: null },
    stocks: [], catalog, entries: [], warehouses: [{ id: 'w', name: 'Central Warehouse' }], members: [],
  }
  const render = (data: Workspace) => renderToStaticMarkup(createElement(InventoryPage, { workspace: data }))
  const empty = render(workspace)
  assert.match(empty, /Assigned branch/)
  assert.match(empty, /No inventory records/)
  assert.equal(empty.match(/<strong>0<\/strong>/g)?.length, 4)
  assert.doesNotMatch(empty, /Catalog only|Moratuwa|Milk|Central Warehouse|Real Mode|Refresh/)
  const loaded = render({ ...workspace, stocks })
  assert.match(loaded, /View details for Green tea/)
  assert.match(loaded, /Reorder Level/)
  assert.doesNotMatch(loaded, /Catalog only|F-4|SKU-001/)
  assert.match(render({ ...workspace, stocks, catalog: [] }), /missing product details/)
  const demo = renderToStaticMarkup(createElement(InventoryPage, { workspace: 'demo' }))
  assert.match(demo, /Demo data/)
  assert.match(demo, /SKU-001/)
})
