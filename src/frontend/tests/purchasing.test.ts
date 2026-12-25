import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dashboardData } from '../src/modules/purchasing/data/mocks/dashboardData.ts'
import { createPurchasingService } from '../src/modules/purchasing/services/purchasingService.ts'
import {
  emptyFilters,
  filterOrders,
  getDashboardCounts,
  getWeeklyOrderCounts,
} from '../src/modules/purchasing/utils/dashboard.ts'

test('dashboard counts reconcile with the complete fixture records', () => {
  assert.equal(dashboardData.orders.length, 14)
  assert.deepEqual(getDashboardCounts(dashboardData), {
    outstanding: 12,
    awaitingReview: 5,
    partial: 3,
    supplierReplies: 3,
    lowStock: 11,
    receipts: 3,
  })
  assert.equal(dashboardData.orders.filter((order) => !order.outstanding).length, 2)
  assert.equal(
    getWeeklyOrderCounts(dashboardData).reduce((sum, week) => sum + week.count, 0),
    14,
  )
  assert.equal(new Set(dashboardData.orders.map((order) => order.id)).size, 14)
  assert.ok(
    dashboardData.orders.every((order) =>
      dashboardData.suppliers.some((supplier) => supplier.id === order.supplierId),
    ),
  )
})
test('filters support references, names, location, status, supplier, month, and combinations', () => {
  const filter = (overrides: Partial<typeof emptyFilters>) =>
    filterOrders(dashboardData, { ...emptyFilters, ...overrides })
  assert.equal(filter({ search: '  po-2401  ' })[0].reference, 'PO-2401')
  assert.equal(filter({ search: 'serendib' }).length, 5)
  assert.equal(filter({ search: 'kelaniya' }).length, 5)
  assert.equal(filter({ status: 'Partially Received' }).length, 3)
  assert.equal(filter({ supplierId: 'sup-02' }).length, 5)
  assert.equal(filter({ month: '2026-10' }).length, 8)
  assert.equal(
    filter({ search: 'PO-2401', status: 'Approved', supplierId: 'sup-01', month: '2026-10' })
      .length,
    1,
  )
  assert.equal(filter({ search: 'PO-2401', status: 'Draft' }).length, 0)
  assert.equal(filter({ search: 'no-such-supplier' }).length, 0)
  assert.equal(filter({}).length, 14)
  assert.equal(getDashboardCounts(dashboardData).outstanding, 12)
})
test('demo service is network independent, returns isolated data, and real never falls back', async () => {
  const original = globalThis.fetch
  let requests = 0
  globalThis.fetch = async () => {
    requests++
    throw new Error('Network forbidden')
  }
  try {
    const service = createPurchasingService('demo')
    const first = await service.getDashboard()
    first.orders.pop()
    assert.equal((await service.getDashboard()).orders.length, 14)
    await assert.rejects(createPurchasingService('real').getDashboard(), /not connected/)
    assert.equal(requests, 0)
  } finally {
    globalThis.fetch = original
  }
})
