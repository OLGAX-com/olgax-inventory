import assert from 'node:assert/strict'
import test from 'node:test'
import type { RealSession } from '../src/services/auth.ts'
import { dashboard, formatCount, stage } from '../src/modules/supplier/services/presentation.ts'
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
  opportunities: [],
  orders: [],
  events: [],
  drafts: null,
}

test('Supplier metrics use consistent two digit counts', () => {
  assert.equal(formatCount(0), '00')
  assert.equal(formatCount(4), '04')
  assert.equal(formatCount(105), '105')
})

test('Supplier reads its authenticated workspace and writes without a supplier selector', async (t) => {
  const calls: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(new Headers(options.headers).get('Authorization'), 'Bearer test-only')
    assert.equal(options.cache, 'no-store')
    calls.push(options.method + ' ' + url)
    if (options.body)
      assert.deepEqual(JSON.parse(String(options.body)), { contactId: 'buyer', text: 'Hello' })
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
  assert.throws(() =>
    supplierApi({ ...session, user: { ...session.user, roles: ['BranchStaff'] } }),
  )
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

test('A forbidden request does not expire a valid Supplier session', async (t) => {
  const client = supplierApi(session)
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 403 }))
  await assert.rejects(
    client.load(),
    (error: unknown) =>
      error instanceof Error &&
      !(error instanceof SessionEnded) &&
      /not authorized/.test(error.message),
  )
})

test('Purchasing buyer clients cannot call Supplier-only offer endpoints', async (t) => {
  const calls: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    calls.push(url)
    return Response.json({})
  })
  const buyerSession: RealSession = {
    ...session,
    user: { id: 'buyer-1', username: 'buyer', roles: ['PurchasingManager'] },
  }
  const client = supplierApi(buyerSession, true)
  await assert.rejects(client.loadOfferProducts(), /unavailable in the Purchasing workspace/)
  await assert.rejects(client.loadOffers(), /unavailable in the Purchasing workspace/)
  await assert.rejects(client.loadAllOffers(), /unavailable in the Purchasing workspace/)
  await assert.rejects(
    client.saveOffer({
      productSkuId: 'sku-1',
      unitPrice: 5,
      availableQuantity: null,
      validUntilUtc: null,
    }),
    /unavailable in the Purchasing workspace/,
  )
  await assert.rejects(
    client.withdrawOffer({ id: 'offer-1' } as never),
    /unavailable in the Purchasing workspace/,
  )
  await assert.rejects(client.offerHistory('offer-1'), /unavailable in the Purchasing workspace/)
  assert.deepEqual(calls, [])
})

test('Supplier offers use authenticated real endpoints and omit a client-supplied owner', async (t) => {
  const calls: { url: string; method: string; body?: string }[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    calls.push({
      url: String(url),
      method: options.method ?? 'GET',
      body: options.body?.toString(),
    })
    assert.equal(new Headers(options.headers).get('Authorization'), 'Bearer test-only')
    const payload = String(url).endsWith('/api/supplier/offers/products')
      ? [
          {
            productSkuId: 'sku-1',
            sku: 'SKU-1',
            productName: 'Test product',
            unitId: 'unit-1',
            unitCode: 'EA',
            unitName: 'Each',
          },
        ]
      : String(url) === '/api/supplier/offers?page=1&pageSize=100'
        ? { items: [], page: 1, pageSize: 100, total: 0 }
        : { id: 'offer-1', version: 1 }
    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  const api = supplierApi(session)
  assert.equal((await api.loadOfferProducts())[0].productSkuId, 'sku-1')
  assert.equal((await api.loadOffers()).total, 0)
  await api.saveOffer({
    productSkuId: 'sku-1',
    unitPrice: 12.5,
    availableQuantity: null,
    validUntilUtc: null,
  })
  assert.deepEqual(
    calls.map((call) => [call.url, call.method]),
    [
      ['/api/supplier/offers/products', 'GET'],
      ['/api/supplier/offers?page=1&pageSize=100', 'GET'],
      ['/api/supplier/offers', 'POST'],
    ],
  )
  assert.equal(JSON.parse(calls[2].body!).supplierId, undefined)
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
    deliveryNotes: [],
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

test('Supplier dashboard only presents requirements returned for the authenticated Supplier workspace', () => {
  const opportunity = {
    id: 'opportunity-1',
    reference: 'LSO-20261220-ABC12345',
    productSkuId: 'sku-1',
    variantId: 'variant-1',
    sku: 'TEA-1',
    productName: 'Tea',
    unitName: 'Pack',
    requiredQuantity: 18,
    createdAtUtc: '2026-12-20T10:00:00Z',
    status: 'Active' as const,
  }
  assert.deepEqual(dashboard({ ...workspace, opportunities: [opportunity] }, '').opportunities, [
    opportunity,
  ])
  assert.deepEqual(
    dashboard({ ...workspace, opportunities: [opportunity] }, 'unrelated').opportunities,
    [],
  )
})
