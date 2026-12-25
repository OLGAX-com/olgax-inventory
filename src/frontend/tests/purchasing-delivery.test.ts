import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { workspaceData } from '../src/modules/purchasing/data/mocks/workspaceData.ts'
import {
  createDeliveryService,
  deliveryMetrics,
  demoDeliveries,
  discrepancySummary,
} from '../src/modules/purchasing/delivery/service.ts'
import { classifyReceiptLoadFailure } from '../src/modules/purchasing/delivery/receiptErrors.ts'
import { PurchasingApiError } from '../src/modules/purchasing/services/realPurchasingService.ts'
import { parsePurchasingRoute, routeHash } from '../src/modules/purchasing/utils/workspace.ts'

test('P11 reconciles every shipment, receipt, price and invoice with existing PO records', () => {
  const before = JSON.stringify(workspaceData),
    records = demoDeliveries(workspaceData)
  assert.equal(records.length, 4)
  assert.deepEqual(deliveryMetrics(records), [4, 1, 3, 1])
  for (const record of records) {
    const order = workspaceData.orders.find((item) => item.id === record.orderId)!
    const line = order.lines.find((item) => item.productId === record.productId)!
    assert.equal(record.shipped, line.quantity)
    assert.equal(record.unitPriceLkr, line.unitPriceLkr)
    assert.equal(record.warehouse, order.warehouse)
    assert.equal(record.orderReference, order.reference)
    if (record.receipt) {
      assert.equal(record.receipt.received, line.receivedQuantity)
      assert.equal(
        record.receipt.accepted + record.receipt.damaged + record.receipt.expired,
        record.receipt.received,
      )
      assert.ok(record.receipt.received <= record.shipped)
    }
    if (record.invoice) assert.equal(record.shipped * Number(record.unitPriceLkr), order.totalLkr)
  }
  assert.match(discrepancySummary(records[1]), /2 damaged/)
  assert.match(discrepancySummary(records[3]), /1 expired/)
  assert.equal(JSON.stringify(workspaceData), before)
})
test('P11 never fetches, REAL rejects explicitly, and returned demo records are isolated', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => {
    throw new Error('Network is forbidden')
  }
  try {
    const service = createDeliveryService('demo'),
      records = await service.getDeliveries(workspaceData)
    records[0].product = 'edited'
    assert.notEqual((await service.getDeliveries(workspaceData))[0].product, 'edited')
    await assert.rejects(
      createDeliveryService('real').getDeliveries(workspaceData),
      /REAL mode does not use demo/,
    )
    assert.deepEqual(await service.getDeliveries({ ...workspaceData, orders: [] }), [])
  } finally {
    globalThis.fetch = originalFetch
  }
})
test('P11 handles local draft overrides without attaching shipments to unsent drafts', () => {
  const data = structuredClone(workspaceData)
  data.orders.find((order) => order.id === 'demo-po-2395')!.origin = 'local'
  assert.equal(
    demoDeliveries(data).some((record) => record.orderId === 'demo-po-2395'),
    false,
  )
})
test('P11 route round-trips delivery and order selection and rejects unknown screen names', () => {
  const route = { screen: 'P11' as const, deliveryId: 'DEL-188', orderId: 'demo-po-2398' }
  assert.deepEqual(parsePurchasingRoute(routeHash(route)), route)
  assert.equal(parsePurchasingRoute('#/purchasing/P12').screen, 'P01')
})
test('P11 distinguishes expired sessions and forbidden receipt access from service failures', () => {
  assert.deepEqual(classifyReceiptLoadFailure(new PurchasingApiError('unauthorized', 401)), {
    status: 'unauthorized',
    code: 401,
    message: 'Your session may have expired. Sign in again to view Warehouse receipts.',
  })
  assert.deepEqual(classifyReceiptLoadFailure(new PurchasingApiError('forbidden', 403)), {
    status: 'unauthorized',
    code: 403,
    message: 'Your account is not authorized to view these Warehouse receipts.',
  })
  assert.deepEqual(classifyReceiptLoadFailure(new PurchasingApiError('offline', 0)), {
    status: 'error',
  })
  assert.deepEqual(classifyReceiptLoadFailure(new Error('unexpected')), { status: 'error' })
})
test('P11 exact Figma SVG exports exist with their original intrinsic dimensions', () => {
  for (const theme of ['light', 'dark'])
    for (const [name, size] of [
      ['truck', 24],
      ['orders', 22],
      ['transit', 22],
      ['received', 22],
      ['invoice', 22],
      ['shield', 24],
      ['navigation', 19],
    ] as const) {
      const source = readFileSync(
        new URL(`../src/modules/purchasing/assets/${theme}-delivery-${name}.svg`, import.meta.url),
        'utf8',
      )
      assert.match(source, new RegExp(`width="${size}"`))
      assert.match(source, new RegExp(`height="${size}"`))
    }
})
