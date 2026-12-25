import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { WarehouseApiError, warehouseService as api } from '../src/services/api/warehouseService.ts'

test('Warehouse uses the current credential, preserves cancellation and encodes identifiers', async (t) => {
  const token = randomUUID()
  const signal = new AbortController().signal
  const calls: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer ' + token)
    assert.equal(init.cache, 'no-store')
    if (url.endsWith('/workspace')) assert.equal(init.signal, signal)
    calls.push((init.method || 'GET') + ' ' + url)
    return init.method ? new Response(null, { status: 204 }) : Response.json({})
  })
  await assert.rejects(api.getFullWorkspace('  '), { status: 401 })
  await api.getFullWorkspace(token, signal)
  await api.initializeZones(token)
  await api.initializeLocationCatalog(token)
  await api.updateShelfLocation(token, 'loc-1', {
    status: 'Available',
    assignedStaff: '@op',
    version: 1,
  })
  await api.createStaffTask(token, { title: 'Cycle count', detail: 'Verify Zone A', tone: 'blue' })
  await api.createRelocationTask(token, {
    sku: 'SKU-1',
    destLocationCode: 'A-R01-S01',
    qty: 4,
    assignedStaff: '@op',
  })
  await api.createManagerInstruction(token, {
    title: 'Isolate batch',
    product: 'Milk',
    detail: 'Move to holding',
    tone: 'amber',
  })
  await api.addExceptionNote(token, 'EXC-1', 'Reviewing', 'Investigating', 'Inspect batch')
  await api.initializeSopAudit(token)
  await api.approveBranchRequest(token, 'REQ/42')
  await api.dismissNotification(token, 'N 1')
  await api.getReports(token, { period: 'Last 7 days', category: 'Dry & fresh' })
  assert.deepEqual(calls, [
    'GET /api/warehouse/workspace',
    'POST /api/warehouse/zones/initialize',
    'POST /api/warehouse/locations/initialize-catalog',
    'PATCH /api/warehouse/locations/loc-1',
    'POST /api/warehouse/staff-tasks',
    'POST /api/warehouse/relocations',
    'POST /api/warehouse/instructions',
    'POST /api/warehouse/exceptions/EXC-1/notes',
    'POST /api/warehouse/sop/initialize',
    'POST /api/warehouse/requests/REQ%2F42/approve',
    'DELETE /api/warehouse/notifications/N%201',
    'GET /api/warehouse/reports?period=Last+7+days&category=Dry+%26+fresh',
  ])
})

test('Warehouse surfaces validation and conflicts, separates 401 and 403, and suppresses server details', async (t) => {
  let status = 400
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json(
      status === 400 ? { errors: { quantity: ['Invalid count'] } } : { message: 'Conflict detail' },
      { status },
    ),
  )
  for (const [code, expected] of [
    [400, /Invalid count/],
    [401, /Session expired/],
    [403, /cannot perform/],
    [409, /Conflict detail/],
    [500, /Warehouse request failed/],
  ] as const) {
    status = code
    await assert.rejects(
      api.completeFulfillmentTask(randomUUID(), 'TASK'),
      (error) =>
        error instanceof WarehouseApiError && error.status === code && expected.test(error.message),
    )
  }
})

test('Warehouse explains a lost connection but keeps a cancelled request recognisable', async (t) => {
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    init.signal?.throwIfAborted()
    throw new TypeError('Failed to fetch')
  })
  await assert.rejects(api.approveBranchRequest(randomUUID(), 'REQ-1'), {
    status: 0,
    message: 'The warehouse service could not be reached. Check your connection and try again.',
  })
  await assert.rejects(api.getFullWorkspace(randomUUID(), AbortSignal.abort()), {
    name: 'AbortError',
  })
})

test('Password changes use shared authentication and require a confirmed response', async (t) => {
  const token = randomUUID()
  const currentPassword = randomUUID()
  const newPassword = randomUUID()
  let status = 400
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, '/api/auth/change-password')
    assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer ' + token)
    assert.equal(init.method, 'POST')
    assert.deepEqual(JSON.parse(String(init.body)), { currentPassword, newPassword })
    return new Response(null, { status })
  })
  const change = () => api.changePassword(token, currentPassword, newPassword)
  await assert.rejects(change(), /Password change failed/)
  status = 401
  assert.equal(await change(), 'unauthorized')
  status = 204
  assert.equal(await change(), 'ok')
})
