import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Entry, Workspace } from '../src/modules/branch/real/branchApi.ts'
import { unreadActivity } from '../src/modules/branch/real/managerRecords.ts'
import { branchApi } from '../src/modules/branch/real/branchApi.ts'
import {
  countError,
  exceptionMatches,
  isException,
  isToday,
  isWithinDays,
  stockStatus,
  warehouseRequestError,
} from '../src/modules/branch/services/branchRules.ts'
import { branchReport, reportFromNote } from '../src/modules/branch/services/branchReports.ts'
import {
  inventoryItems,
  staffActivities,
  staffExceptions,
  staffScanProducts,
} from '../src/modules/branch/services/branchViews.ts'
import { chartCeiling, dailyCounts } from '../src/modules/branch/services/stockTrend.ts'
import type { RealSession } from '../src/services/auth.ts'

const entry = (values: Partial<Entry>): Entry => ({
  id: 'e1',
  kind: 'Count',
  actorId: 'staff',
  recipientId: null,
  productSkuId: 'milk',
  quantity: 4,
  note: '',
  status: 'Recorded',
  createdUtc: '2026-12-01T10:00:00Z',
  priority: null,
  destinationId: null,
  requestGroupId: null,
  reviewedUtc: null,
  reviewedById: null,
  ...values,
})
const workspace: Workspace = {
  member: {
    locationId: 'branch',
    name: 'Test branch',
    code: 'BR-T',
    address: '',
    fullName: null,
    notificationsReadUtc: null,
    theme: 'light',
  },
  warehouses: [],
  catalog: [
    { id: 'milk', sku: 'MILK', name: 'Milk', category: 'Dairy', barcode: '479', status: 'Active' },
    { id: 'tea', sku: 'TEA', name: 'Tea', category: 'Drinks', barcode: null, status: 'Active' },
  ],
  stocks: [
    { skuId: 'milk', quantity: 2, threshold: 5, version: 'v1' },
    { skuId: 'tea', quantity: 40, threshold: 5, version: 'v2' },
    { skuId: 'deleted', quantity: 1, threshold: 5, version: 'v3' },
  ],
  entries: [
    entry({}),
    entry({ id: 'e2', kind: 'Damage', status: 'Pending', note: 'Leaking' }),
    entry({ id: 'e3', kind: 'Message', productSkuId: null, note: 'Private' }),
  ],
  members: [],
}

test('damage, expiry and near expiry are the exception kinds', () => {
  assert.deepEqual(
    ['Damage', 'Expiry', 'Near expiry', 'Count', 'Message'].filter((kind) => isException({ kind })),
    ['Damage', 'Expiry', 'Near expiry'],
  )
})

test('the Expired filter keeps expired reports and drops near-expiry reports', () => {
  assert.equal(exceptionMatches(entry({ kind: 'Expiry' }), 'Expiry'), true)
  assert.equal(exceptionMatches(entry({ kind: 'Near expiry' }), 'Expiry'), false)
  assert.equal(exceptionMatches(entry({ kind: 'Near expiry' }), ''), true)
})

test('stock is low at the threshold and out of stock at zero', () => {
  assert.equal(stockStatus({ quantity: 0, threshold: 5 }), 'Out of stock')
  assert.equal(stockStatus({ quantity: 5, threshold: 5 }), 'Low stock')
  assert.equal(stockStatus({ quantity: 6, threshold: 5 }), 'Available')
})

test('a count must be a whole number, and an empty field is not zero', () => {
  for (const value of ['', '  ', '-1', '1.5', 'abc', '2147483648'])
    assert.notEqual(countError(value), '', value)
  assert.equal(countError('0'), '')
  assert.equal(countError('24'), '')
})

test('today is the local day of the user, not the UTC day', () => {
  const lateEvening = new Date(2026, 11, 5, 23, 30)
  const earlyMorning = new Date(2026, 11, 5, 0, 30)
  assert.equal(isToday(earlyMorning.toISOString(), lateEvening), true)
  assert.equal(isToday(lateEvening.toISOString(), earlyMorning), true)
  assert.equal(isToday(new Date(2026, 11, 4, 23, 59).toISOString(), earlyMorning), false)
})

test('the period filter counts back from the given time', () => {
  const now = Date.parse('2026-12-10T00:00:00Z')
  assert.equal(isWithinDays('2026-12-03T00:00:00Z', 7, now), true)
  assert.equal(isWithinDays('2026-12-02T23:59:59Z', 7, now), false)
})

test('a warehouse request needs different products and whole quantities', () => {
  const line = { sku: 'MILK', name: 'Milk', quantity: 3 }
  assert.equal(warehouseRequestError([line]), '')
  assert.match(warehouseRequestError([]), /at least one/)
  assert.match(warehouseRequestError([{ ...line, sku: '' }]), /valid item/)
  assert.match(warehouseRequestError([{ ...line, quantity: 1.5 }]), /whole-number/)
  assert.match(warehouseRequestError([line, line]), /only once/)
  assert.match(
    warehouseRequestError(Array.from({ length: 101 }, (_, i) => ({ ...line, sku: `S${i}` }))),
    /100/,
  )
})

test('each branch report has its own columns and rows', () => {
  assert.deepEqual(branchReport('Low stock', workspace, workspace.entries), {
    columns: ['SKU', 'Product', 'Category', 'Quantity', 'Threshold'],
    rows: [
      ['MILK', 'Milk', 'Dairy', 2, 5],
      ['', '', '', 1, 5],
    ],
  })
  const exceptions = branchReport('Exceptions', workspace, workspace.entries)
  assert.deepEqual(exceptions.columns, ['Date', 'SKU', 'Activity', 'Quantity', 'Status'])
  assert.deepEqual(exceptions.rows[0].slice(1), ['MILK', 'Damage', 4, 'Pending'])
  assert.equal(branchReport('Movement', workspace, workspace.entries).rows.length, 1)
})

test('the saved export note tells which report was requested', () => {
  assert.equal(reportFromNote('Low stock · CSV'), 'Low stock')
  assert.equal(reportFromNote('[DEVELOPMENT SAMPLE] Movement · CSV'), 'Movement')
  assert.equal(reportFromNote('Something else'), 'Inventory')
})

test('screens skip stock of products that are no longer in the catalogue', () => {
  assert.deepEqual(
    inventoryItems(workspace).map((item) => [item.sku, item.status, item.notes]),
    [
      ['MILK', 'Low stock', 'Replenishment needed'],
      ['TEA', 'Available', '—'],
    ],
  )
  assert.deepEqual(
    staffScanProducts(workspace).map((item) => [item.sku, item.barcode, item.stock]),
    [
      ['MILK', '479', 2],
      ['TEA', '', 40],
    ],
  )
})

test('staff lists show only their own kinds of records', () => {
  assert.deepEqual(
    staffActivities(workspace).map((item) => item.id),
    ['e1'],
  )
  assert.deepEqual(
    staffExceptions(workspace).map((item) => [item.id, item.product, item.type, item.note]),
    [['e2', 'Milk', 'Damage', 'Leaking']],
  )
})

test('notifications show news of other people and reviews of own records', () => {
  const data: Workspace = {
    ...workspace,
    member: { ...workspace.member, notificationsReadUtc: '2026-12-01T00:00:00Z' },
    entries: [
      entry({ id: 'own', actorId: 'me' }),
      entry({ id: 'reviewed', actorId: 'me', reviewedUtc: '2026-12-02T00:00:00Z' }),
      entry({ id: 'other', actorId: 'staff' }),
      entry({ id: 'to-me', actorId: 'staff', recipientId: 'me' }),
      entry({ id: 'old', actorId: 'staff', createdUtc: '2026-11-30T00:00:00Z' }),
    ],
  }
  const ids = (manager: boolean) => unreadActivity(data, 'me', manager).map((item) => item.id)
  assert.deepEqual(ids(true), ['reviewed', 'other', 'to-me'])
  assert.deepEqual(ids(false), ['reviewed', 'to-me'])
})

test('the stock trend separates increases and decreases of each day', () => {
  const values = dailyCounts(
    [
      entry({ quantity: 7 }),
      entry({ quantity: -2 }),
      entry({ quantity: 3, createdUtc: '2026-11-30T08:00:00Z' }),
      entry({ kind: 'Scan', quantity: 100 }),
      entry({ quantity: 50, createdUtc: '2026-11-01T08:00:00Z' }),
    ],
    3,
    new Date('2026-12-01T12:00:00Z'),
  )
  assert.deepEqual(values, [
    { day: '11-29', received: 0, issued: 0 },
    { day: '11-30', received: 3, issued: 0 },
    { day: '12-01', received: 7, issued: 2 },
  ])
  assert.equal(chartCeiling(values), 9)
  assert.equal(chartCeiling([]), 3)
})

const session: RealSession = {
  mode: 'real',
  accessToken: 'test-session',
  user: { id: '1', username: 'test-user', roles: ['BranchStaff'] },
}
const replyWith =
  (body: string, status = 400) =>
  async () =>
    new Response(body, { status })

test('the branch service message reaches the user', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', replyWith('Select distinct active SKUs.'))
  await assert.rejects(branchApi(session, 'entries', 'POST', {}), /Select distinct active SKUs/)
  mock.mock.mockImplementation(
    replyWith(JSON.stringify({ title: 'Invalid', errors: { Note: ['The note is too long.'] } })),
  )
  await assert.rejects(branchApi(session, 'entries', 'POST', {}), /The note is too long\./)
  mock.mock.mockImplementation(replyWith(JSON.stringify({ title: 'The record was changed.' }), 409))
  await assert.rejects(branchApi(session, 'entries', 'POST', {}), /The record was changed\./)
  mock.mock.mockImplementation(replyWith('<html>Bad gateway</html>', 502))
  await assert.rejects(branchApi(session, 'workspace'), /Branch service could not complete/)
})

test('a lost connection gives a clear message', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => {
    throw new TypeError('Failed to fetch')
  })
  await assert.rejects(branchApi(session, 'workspace'), /Could not reach the branch service/)
})
