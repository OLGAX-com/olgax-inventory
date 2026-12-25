import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { adminAssets } from '../src/modules/admin/assets/assets.ts'
import { createAdminDashboardService } from '../src/modules/admin/services/adminDashboardService.ts'
import { AuthServiceError, type Session } from '../src/services/auth.ts'

const realSession: Session = {
  mode: 'real',
  accessToken: 'in-memory-test-token',
  user: { id: 'admin-id', username: 'admin-test', roles: ['Admin'] },
}

const apiDashboard = {
  generatedAtUtc: '2026-12-15T12:00:00Z',
  totalProducts: { available: true, value: 12, note: 'Products.' },
  activeUsers: { available: true, value: 3, note: 'Users.' },
  activeBranches: { available: true, value: 2, note: 'Branches.' },
  activeWarehouses: { available: true, value: 1, note: 'Warehouses.' },
  pendingPurchaseOrders: { available: true, value: 4, note: 'Drafts only.' },
  lowStockItems: { available: false, value: null, note: 'Not reconciled.' },
  lowStockByLocation: { available: false, value: null, note: 'Not reconciled.' },
  todayMovements: { available: false, value: null, note: 'No movement ledger.' },
  stockFlowChangePercent: { available: false, value: null, note: 'No comparable period.' },
  movementSamples: { available: false, value: null, note: 'No movement ledger.' },
  topSellers: { available: false, value: null, note: 'No sales source.' },
  recentActivity: [
    {
      id: 'event-1',
      title: 'Signed in',
      category: 'accounts',
      outcome: 'succeeded',
      occurredAtUtc: '2026-12-15T11:59:00Z',
    },
  ],
  recentActivityCoverage: 'partial',
  recentActivityNote: 'Recent activity is partial.',
}

test('Admin demo data is isolated, network independent, and never returned in real mode', async () => {
  const original = globalThis.fetch
  let requests = 0
  globalThis.fetch = async () => {
    requests++
    throw new Error('Network forbidden')
  }
  try {
    const demo = createAdminDashboardService('demo')
    const first = await demo.getDashboard()
    first.lowStock.value![0].items = 0
    first.topSellers.value!.length = 0
    const next = await demo.getDashboard()
    assert.equal(next.lowStock.value![0].items, 15)
    assert.equal(next.topSellers.value!.length, 3)
    await assert.rejects(
      createAdminDashboardService('real').getDashboard(),
      /requires an authenticated session/,
    )
    assert.equal(requests, 0)
  } finally {
    globalThis.fetch = original
  }
})

test('Admin fixture summaries are coherent and independent from Purchasing browser data', async () => {
  const data = await createAdminDashboardService('demo').getDashboard()
  assert.equal(
    data.lowStock.value!.reduce((sum, row) => sum + row.items, 0),
    38,
  )
  assert.ok(
    data.lowStock.value!.every((row) => row.items >= 0 && row.items <= (data.lowStock.scale ?? 0)),
  )
  assert.ok(data.topSellers.value!.every((row) => row.percentage >= 0 && row.percentage <= 100))
  assert.equal(
    new Set(data.topSellers.value!.map((row) => row.sku)).size,
    data.topSellers.value!.length,
  )
  assert.equal(data.movementSamples.value!.length, 12)
  assert.ok(
    data.movementSamples.value!.every(
      (height) => height > 0 && height <= (data.movementSamples.scale ?? 0),
    ),
  )
  assert.equal(new Set(data.activity.map((row) => row.id)).size, data.activity.length)
})

test('Real dashboard sends the in-memory bearer token, uses no-store and adapts truthful unavailable metrics', async () => {
  const original = globalThis.fetch
  let request: RequestInfo | URL | undefined
  let init: RequestInit | undefined
  globalThis.fetch = async (input, options) => {
    request = input
    init = options
    return new Response(JSON.stringify(apiDashboard), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }
  try {
    const data = await createAdminDashboardService(realSession).getDashboard()
    assert.equal(request, '/api/admin/dashboard')
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer in-memory-test-token')
    assert.equal(init?.cache, 'no-store')
    assert.equal(data.totalProducts.value, 12)
    assert.equal(data.lowStock.available, false)
    assert.equal(data.lowStock.value, null)
    assert.equal(data.topSellers.value, null)
    assert.equal(data.activity[0].displayWhen?.endsWith('UTC'), true)
    assert.equal(data.activityCoverage, 'partial')
  } finally {
    globalThis.fetch = original
  }
})

test('Real dashboard distinguishes session expiry and Admin authorization failures', async () => {
  const original = globalThis.fetch
  let rejected: Session | undefined
  globalThis.fetch = async () => new Response(null, { status: 401 })
  try {
    await assert.rejects(
      createAdminDashboardService(realSession, (session) => {
        rejected = session
      }).getDashboard(),
      (error: unknown) => error instanceof AuthServiceError && error.kind === 'authentication',
    )
    assert.equal(rejected, realSession)
    globalThis.fetch = async () => new Response(null, { status: 403 })
    await assert.rejects(
      createAdminDashboardService(realSession).getDashboard(),
      (error: unknown) => error instanceof AuthServiceError && error.kind === 'authorization',
    )
  } finally {
    globalThis.fetch = original
  }
})

test('Real dashboard rejects malformed responses and backend outages without demo fallback', async () => {
  const original = globalThis.fetch
  try {
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          ...apiDashboard,
          totalProducts: { available: true, value: -1, note: null },
        }),
        { status: 200 },
      )
    await assert.rejects(
      createAdminDashboardService(realSession).getDashboard(),
      /response was invalid/,
    )
    globalThis.fetch = async () => new Response('unavailable', { status: 503 })
    await assert.rejects(
      createAdminDashboardService(realSession).getDashboard(),
      /could not be loaded/,
    )
  } finally {
    globalThis.fetch = original
  }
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
