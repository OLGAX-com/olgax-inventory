import assert from 'node:assert/strict'
import test from 'node:test'
import type { RealSession } from '../src/services/auth.ts'
import { dashboard, stage } from '../src/modules/supplier/services/presentation.ts'
import { supplierApi, SessionEnded } from '../src/modules/supplier/services/supplierApi.ts'
import type { PortalOrder, Workspace } from '../src/modules/supplier/types/portal.ts'

const session: RealSession = {
  mode: 'real',
  accessToken: 'test-only',
  user: { id: '1', username: 'supplier', roles: ['Supplier'] },
}
const workspace: Workspace = {
  profile: {
    name: 'Account',
    username: 'supplier',
    phone: '',
    email: '',
    company: '',
    theme: 'light',
    version: 0,
    notifications: true,
  },
  contacts: [],
  proposals: [],
  orders: [],
  events: [],
  drafts: null,
}

test('Supplier reads its authenticated workspace and writes without a supplier selector', async (t) => {
  const calls: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(new Headers(options.headers).get('Authorization'), 'Bearer test-only')
    assert.equal(options.cache, 'no-store')
    calls.push(options.method + ' ' + url)
    if (options.body) assert.deepEqual(JSON.parse(String(options.body)), { contactId: 'buyer', text: 'Hello' })
    return Response.json(workspace)
  })
  const client = supplierApi(session)
  assert.deepEqual(await client.load(), workspace)
  await client.save('messages', { contactId: 'buyer', text: 'Hello' })
  assert.deepEqual(calls, ['GET /api/supplier/workspace', 'POST /api/supplier/messages'])
})

test('A failed request, invalid identity or incomplete setup never yields sample data', async (t) => {
  const client = supplierApi(session)
  assert.throws(() => supplierApi({ ...session, setupStep: 'email' }))
  assert.throws(() => supplierApi({ ...session, user: { ...session.user, roles: ['BranchStaff'] } }))
  assert.throws(() => supplierApi(session, true))
  const mock = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 401 }))
  await assert.rejects(client.load(), SessionEnded)
  mock.mock.mockImplementation(async () => new Response(null, { status: 503 }))
  await assert.rejects(client.load(), /unavailable/)
  mock.mock.mockImplementation(async () =>
    Response.json({ ...workspace, profile: { username: 'someone-else' } }),
  )
  await assert.rejects(client.load(), /Invalid supplier/)
  mock.mock.mockImplementation(async () => {
    throw new TypeError('offline')
  })
  await assert.rejects(client.load(), /offline/)
})

test('Dashboard counts come from private records and filtering never changes totals', () => {
  const empty = dashboard(workspace, '')
  assert.equal(empty.open, 0)
  assert.equal(empty.recent.length + empty.pipeline.length + empty.alerts.length, 0)
  const order: PortalOrder = {
    id: 'one',
    reference: 'one',
    supplier: 'supplier',
    warehouse: 'central',
    due: null,
    issuedAt: '',
    response: 'Awaiting reply',
    shipment: null,
    note: '',
    version: 1,
    lines: [{ sku: 'A', product: 'Tea', unit: 'Pack', quantity: 5, unitPrice: 15, received: 0 }],
    receipts: [],
    returns: [],
    received: false,
    invoicedAt: null,
    total: 75,
    responses: [],
    shipments: [],
    canInvoice: false,
  }
  const received = {
    ...order,
    id: 'two',
    reference: 'two',
    response: 'Accepted',
    shipment: 'Dispatched',
    received: true,
  }
  assert.equal(stage(received), 'Received')
  const d = dashboard({ ...workspace, orders: [order, received] }, 'one')
  assert.deepEqual([d.open, d.awaiting, d.deliveries, d.recent.length], [1, 1, 1, 1])
  assert.equal(d.recent[0].qty, '5 units')
})
