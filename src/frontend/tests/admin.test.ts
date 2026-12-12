import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { adminAssets } from '../src/modules/admin/assets/assets.ts'
import { createAdminDashboardService } from '../src/modules/admin/services/adminDashboardService.ts'

test('Admin demo data is isolated, network independent, and never returned in real mode', async () => {
  const original = globalThis.fetch
  let requests = 0
  globalThis.fetch = async () => { requests++; throw new Error('Network forbidden') }
  try {
    const demo = createAdminDashboardService('demo')
    const first = await demo.getDashboard()
    first.lowStock[0].items = 0
    first.topSellers.length = 0
    const next = await demo.getDashboard()
    assert.equal(next.lowStock[0].items, 15)
    assert.equal(next.topSellers.length, 3)
    await assert.rejects(createAdminDashboardService('real').getDashboard(), /No demo data is used in REAL mode/)
    assert.equal(requests, 0)
  } finally { globalThis.fetch = original }
})

test('Admin fixture summaries are coherent and independent from Purchasing browser data', async () => {
  const data = await createAdminDashboardService('demo').getDashboard()
  assert.equal(data.lowStock.reduce((sum, row) => sum + row.items, 0), 38)
  assert.ok(data.lowStock.every(row => row.items >= 0 && row.items <= data.lowStockScale))
  assert.ok(data.topSellers.every(row => row.percentage >= 0 && row.percentage <= 100))
  assert.equal(new Set(data.topSellers.map(row => row.sku)).size, data.topSellers.length)
  assert.equal(data.movementSamples.length, 12)
  assert.ok(data.movementSamples.every(height => height > 0 && height <= 199))
  assert.equal(new Set(data.activity.map(row => row.id)).size, data.activity.length)
})

test('every Admin Figma SVG exists locally with the original exported dimensions', async () => {
  for (const asset of Object.values(adminAssets)) {
    const file = new URL(`../public${asset.src}`, import.meta.url)
    assert.ok((await stat(file)).size > 0, asset.src)
    const root = (await readFile(file, 'utf8')).match(/<svg\b[^>]*>/)?.[0]
    assert.ok(root, asset.src)
    assert.equal(Number(root.match(/\bwidth="([\d.]+)"/)?.[1]), asset.width, asset.src)
    assert.equal(Number(root.match(/\bheight="([\d.]+)"/)?.[1]), asset.height, asset.src)
  }
})
