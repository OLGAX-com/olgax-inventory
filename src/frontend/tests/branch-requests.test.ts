import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as element } from 'react'
import { renderToStaticMarkup as render } from 'react-dom/server'
import { tsImport } from 'tsx/esm/api'
import { registerSsrHooks } from './ssr-load-hook.ts'
import {
  branchApi,
  BranchAccessDenied,
  SessionExpired,
  type Entry,
  type RequestEvent,
  type Workspace,
} from '../src/modules/branch/real/branchApi.ts'
import { warehouseRequestError } from '../src/modules/branch/services/branchRules.ts'
import { staffRequests } from '../src/modules/branch/services/branchViews.ts'
import { inventoryPage } from '../src/modules/branch/services/inventory.ts'
import {
  emptyFilters,
  filterRequests,
  requestRows,
  requestTime,
  requestTotals,
} from '../src/modules/branch/services/requests.ts'

const createdUtc = '2026-12-17T19:10:00Z'
const base: Entry = {
  id: 'wh1',
  requestGroupId: 'group-1',
  kind: 'Warehouse request',
  actorId: 'manager',
  recipientId: null,
  destinationId: 'central',
  productSkuId: 'p',
  status: 'Approved',
  createdUtc,
  note: 'Restock',
  quantity: 3,
  priority: 'Medium',
  reviewedUtc: null,
  reviewedById: null,
}
const staff: Entry = {
  ...base,
  id: 'shortage',
  requestGroupId: null,
  kind: 'Request',
  actorId: 'staff',
  status: 'Pending',
  priority: 'High',
  destinationId: null,
}
const initial: RequestEvent = {
  id: 1,
  entryId: 'wh1',
  stage: 'Pending',
  actor: 'manager',
  quantity: 5,
  occurredUtc: createdUtc,
  comment: 'Restock',
  title: 'Restock tea',
  requiredOn: '2026-12-20',
  additionalNotes: 'Use gate two',
  warehouseSku: 'STOCK-A',
}
const adjusted: RequestEvent = {
  ...initial,
  id: 2,
  quantity: 3,
  occurredUtc: '2026-12-18T10:00:00Z',
  actor: 'warehouse',
  stage: 'Quantity adjusted',
  comment: 'Short supply',
}
const data: Workspace = {
  member: {
    name: 'South',
    code: 'S',
    locationId: 'local',
    theme: 'light',
    fullName: 'Manager',
    address: '',
    notificationsReadUtc: null,
  },
  members: [{ id: 'staff', name: 'Team member', username: 'staff', roles: ['BranchStaff'] }],
  warehouses: [{ id: 'central', name: 'Central', central: true }],
  stocks: [],
  catalog: [
    { id: 'p', sku: 'TEA', name: 'Tea', status: 'Active', barcode: null, category: 'Drinks' },
  ],
  entries: [
    staff,
    base,
    { ...base, id: 'wh2', productSkuId: 'unavailable' },
    { ...staff, kind: 'Message', id: 'secret' },
  ],
  requestEvents: [initial, adjusted],
  warehouseLinks: [{ groupId: 'group-1', requestCode: 'BREQ-1000' }],
}

test('warehouse grouping, quantities and stage totals distinguish approvals, work and partial dispatch', () => {
  const rows = requestRows(data)
  assert.deepEqual(requestTotals(rows), {
    Total: 2,
    Pending: 1,
    Approved: 1,
    Rejected: 0,
    Fulfilled: 0,
  })
  assert.equal(rows[1].lines[0].requested, 5)
  assert.equal(rows[1].lines[0].approved, 3)
  assert.equal(rows[1].lines[0].fulfilled, 0)
  assert.equal(rows[1].lines[1].name, 'Unavailable item')
  assert.deepEqual(
    rows[1].history.map((e) => e.stage),
    ['Submitted', 'Pending', 'Quantity adjusted'],
  )
  const picking = { ...adjusted, id: 3, stage: 'Packing' }
  assert.equal(
    requestRows({ ...data, requestEvents: [initial, picking, adjusted] })[1].status,
    'Processing',
  )
  const shipped = { ...base, status: 'Dispatched' }
  assert.equal(requestRows(data, [shipped])[0].status, 'Partially Fulfilled')
  const complete = { ...shipped, quantity: 5 }
  assert.equal(
    requestRows(data, [complete, { ...base, id: 'wh2' }])[0].status,
    'Partially Fulfilled',
  )
  assert.equal(
    requestRows(data, [complete, { ...base, id: 'wh2', status: 'Rejected' }])[0].status,
    'Partially Fulfilled',
  )
  assert.equal(requestRows(data, [complete])[0].status, 'Fulfilled')
  assert.equal(requestRows(data, [{ ...staff, status: 'Approved' }])[0].status, 'Approved')
})

test('search combines with priority, type, status and branch date and clamps pagination', () => {
  const rows = requestRows(data)
  const filters = {
    query: 'stock-a',
    date: '2026-12-18',
    type: 'Warehouse stock',
    status: 'Approved',
    priority: 'Medium',
  }
  for (const query of ['stock-a', 'Breq-1000', 'group-1', 'restock TEA'])
    assert.deepEqual(filterRequests(rows, { ...filters, query }), [rows[1]])
  for (const change of [
    { type: 'Staff shortage' },
    { date: '2026-12-17' },
    { priority: 'High' },
    { status: 'Fulfilled' },
  ])
    assert.deepEqual(filterRequests(rows, { ...filters, ...change }), [])
  assert.equal(requestTime(createdUtc), requestTime(createdUtc.slice(0, -1)))
  assert.match(requestTime(createdUtc), /00:40/)
  assert.equal(inventoryPage(rows, 2, 1).rows[0].id, 'group-1')
  assert.equal(inventoryPage(filterRequests(rows, filters), 2, 1).current, 1)
  assert.deepEqual(filterRequests(rows, emptyFilters), rows)
})

test('staff feedback is associated with the original request and leaves the message intact', () => {
  const decision = {
    ...adjusted,
    entryId: staff.id,
    actor: 'manager',
    stage: 'Rejected',
    comment: 'Stock available upstairs',
  }
  const [row] = staffRequests({
    ...data,
    entries: [{ ...staff, status: 'Rejected' }],
    requestEvents: [initial, decision],
  })
  assert.equal(row.review?.comment, decision.comment)
  assert.equal(row.review?.actor, 'manager')
  assert.equal(row.note, staff.note)
  assert.equal(staffRequests(data)[0].review, undefined)
})

test('warehouse quantities reject overflow, duplicates, fractions and empty orders', () => {
  const a = { sku: 'A', quantity: 2147483647, name: 'Item A' }
  const b = { sku: 'B', quantity: 1, name: 'Item B' }
  for (const lines of [[], [a, b], [b, b], [{ ...b, quantity: 1.5 }], [{ ...b, quantity: 0 }]])
    assert.ok(warehouseRequestError(lines))
  assert.equal(warehouseRequestError([{ ...a, quantity: 2 }, b]), '')
})

test('API reads the server receipt only on success and keeps authorization errors distinct', async (t) => {
  let status = 204
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(url, '/api/branch/warehouse-requests')
    assert.equal(options.method, 'POST')
    assert.equal(new Headers(options.headers).get('Authorization'), 'Bearer test-token')
    return new Response(null, { status, headers: { 'X-Request-Id': 'receipt' } })
  })
  const receipts: string[] = []
  const post = () =>
    branchApi(
      { accessToken: 'test-token' } as Parameters<typeof branchApi>[0],
      'warehouse-requests',
      'POST',
      {},
      (id) => receipts.push(id),
    )
  await post()
  status = 401
  await assert.rejects(post, SessionExpired)
  status = 403
  await assert.rejects(post, BranchAccessDenied)
  status = 503
  await assert.rejects(post)
  assert.deepEqual(receipts, ['receipt'])
})

test('live dashboard, empty state, request history and staff-only decision controls render without writes', async (t) => {
  const css = registerSsrHooks()
  t.after(() => css.deregister())
  const options = { parentURL: import.meta.url, tsconfig: './tsconfig.app.json' }
  const { RealManagerRequests } = await tsImport(
    '../src/modules/branch/real/RealManagerRequests.tsx',
    options,
  )
  const { RequestDetails } = await tsImport(
    '../src/modules/branch/components/requests/RequestDetails.tsx',
    options,
  )
  const save = () => {
    throw new Error('Unexpected save')
  }
  const page = render(element(RealManagerRequests, { data, save }))
  for (const text of [
    'Total Requests',
    'Fulfilled Requests',
    'Search requests',
    'Team member',
    'Restock tea',
    'BREQ-1000',
    'New stock request',
  ])
    assert.ok(page.includes(text))
  assert.doesNotMatch(page, /secret|DEVELOPMENT SAMPLE/)
  assert.match(
    render(element(RealManagerRequests, { data: { ...data, entries: [] }, save })),
    /No requests have been submitted/,
  )
  const details = requestRows(data).map((row) =>
    render(element(RequestDetails, { row, branch: data.member, save, onClose: () => {} })),
  )
  assert.match(details[0], />Approve</)
  assert.match(details[0], />Reject</)
  assert.doesNotMatch(details[1], />Approve<|>Reject</)
  for (const expected of ['Request history', 'Use gate two', 'Short supply', '2026-12-20'])
    assert.ok(details[1].includes(expected))
})
