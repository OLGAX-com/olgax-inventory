import test from 'node:test'
import assert from 'node:assert/strict'
import { workspaceData } from '../src/modules/purchasing/data/mocks/workspaceData.ts'
import { demoDeliveries, findSelectedDelivery } from '../src/modules/purchasing/delivery/service.ts'
import {
  filterIssuedOrders,
  issuedOrderCsvRows,
} from '../src/modules/purchasing/utils/issuedOrders.ts'
import { reportPeriodStart } from '../src/modules/purchasing/utils/reportPeriods.ts'
import type { PortalOrder } from '../src/modules/supplier/types/portal.ts'

const order = (change: Partial<PortalOrder>): PortalOrder => ({
  id: 'order-1',
  reference: 'PO-1',
  supplier: 'Beta Foods',
  warehouse: 'Main',
  due: null,
  issuedAt: '2026-05-01T00:00:00Z',
  response: 'Accepted',
  shipment: null,
  note: '',
  version: 1,
  lines: [{ sku: 'SKU-1', product: 'Rice', unit: 'kg', quantity: 5, received: 0, unitPrice: 10 }],
  receipts: [],
  returns: [],
  received: false,
  invoicedAt: null,
  total: 50,
  responses: [],
  shipments: [],
  canInvoice: false,
  deliveryNotes: [],
  ...change,
})
const older = order({})
const newer = order({
  id: 'order-2',
  reference: 'PO-2',
  supplier: 'Alpha Foods',
  issuedAt: '2026-05-02T00:00:00Z',
  shipment: 'Dispatched',
})
const all = { search: '', stage: '', sort: '' }
const references = (orders: PortalOrder[]) => orders.map((item) => item.reference)

test('issued orders show the latest order first', () => {
  assert.deepEqual(references(filterIssuedOrders([older, newer], all)), ['PO-2', 'PO-1'])
})

test('issued orders can be sorted by supplier name', () => {
  const sorted = filterIssuedOrders([older, newer], { ...all, sort: 'supplier' })

  assert.deepEqual(
    sorted.map((item) => item.supplier),
    ['Alpha Foods', 'Beta Foods'],
  )
})

test('issued orders are filtered by stage and by product search', () => {
  const accepted = filterIssuedOrders([older, newer], { ...all, stage: 'Accepted' })
  const withRice = filterIssuedOrders([older, newer], { ...all, search: 'rice' })
  const unknown = filterIssuedOrders([older, newer], { ...all, search: 'no such product' })

  assert.deepEqual(references(accepted), ['PO-1'])
  assert.equal(withRice.length, 2)
  assert.deepEqual(unknown, [])
})

test('each CSV row has one value for every column title', () => {
  const [titles, ...rows] = issuedOrderCsvRows([older])

  assert.equal(rows.length, 1)
  assert.equal(rows[0].length, titles.length)
  assert.equal(rows[0][titles.indexOf('Order')], 'PO-1')
  assert.equal(rows[0][titles.indexOf('Stage')], 'Accepted')
  assert.equal(rows[0][titles.indexOf('Order value LKR')], 50)
})

test('the report period counts back whole days, also into the previous year', () => {
  assert.equal(reportPeriodStart(30, '2026-01-15'), '2025-12-16')
  assert.equal(reportPeriodStart(null, '2026-01-15'), undefined)
})

test('the delivery page opens the clicked record, then the linked record, then the first record', () => {
  const records = demoDeliveries(workspaceData)
  const [first, second, third] = records

  const clicked = findSelectedDelivery(records, second.id, { screen: 'P11', deliveryId: third.id })
  const linkedDelivery = findSelectedDelivery(records, null, {
    screen: 'P11',
    deliveryId: third.id,
  })
  const linkedOrder = findSelectedDelivery(records, null, {
    screen: 'P11',
    orderId: second.orderId,
  })

  assert.equal(clicked, second)
  assert.equal(linkedDelivery, third)
  assert.equal(linkedOrder?.orderId, second.orderId)
  assert.equal(findSelectedDelivery(records, null, { screen: 'P11' }), first)
})

test('a link to an unknown delivery does not open a different one', () => {
  const records = demoDeliveries(workspaceData)

  const selected = findSelectedDelivery(records, null, { screen: 'P11', deliveryId: 'unknown' })

  assert.equal(selected, undefined)
})
