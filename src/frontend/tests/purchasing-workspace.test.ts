import test from 'node:test'
import assert from 'node:assert/strict'
import { workspaceData } from '../src/modules/purchasing/mocks/workspaceData.ts'
import { createDemoWorkspaceService, createWorkspaceService, PURCHASING_STORAGE_KEY } from '../src/modules/purchasing/services/workspaceService.ts'
import { validateDraft, validateRealDraft, draftSubtotal, priceToCents } from '../src/modules/purchasing/utils/drafts.ts'
import { createRealPurchasingService, PurchasingApiError } from '../src/modules/purchasing/services/realPurchasingService.ts'
import { csvText, parsePurchasingRoute, routeHash, ordersForQueue } from '../src/modules/purchasing/utils/workspace.ts'
import { getWeeklyOrderCounts } from '../src/modules/purchasing/utils/dashboard.ts'
import type { DraftInput } from '../src/modules/purchasing/domain.ts'

const draft = (): DraftInput => ({ supplierId: 'sup-01', warehouseId: workspaceData.warehouses[0].id, expectedOn: '', notes: 'Fictional test draft', lines: [{ productId: workspaceData.products[0].id, quantity: '3', unitPriceLkr: '123.45' }] })
function memory() {
  const values = new Map<string, string>([['another-module', 'preserve']])
  return { values, getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value) }, removeItem: (key: string) => { values.delete(key) } }
}
test('workspace fixture references, totals, receipts, and counts are coherent', () => {
  const data = workspaceData
  for (const order of data.orders) {
    assert.ok(data.suppliers.some(item => item.id === order.supplierId))
    assert.ok(data.warehouses.some(item => item.id === order.warehouseId))
    assert.equal(Math.round(order.totalLkr * 100), order.lines.reduce((sum, line) => sum + priceToCents(line.unitPriceLkr)! * line.quantity, 0))
    for (const line of order.lines) { assert.ok(data.products.some(item => item.id === line.productId)); assert.ok(line.receivedQuantity === null || line.receivedQuantity <= line.quantity) }
  }
  for (const record of [...data.alerts, ...data.proposals]) {
    assert.ok(data.products.some(item => item.id === record.productId))
    assert.ok(data.warehouses.some(item => item.id === record.warehouseId))
  }
  for (const offer of data.offers) { assert.ok(data.suppliers.some(item => item.id === offer.supplierId)); assert.ok(data.products.some(item => item.id === offer.productId)) }
  assert.equal(data.orders.filter(item => item.outstanding).length, 12)
  assert.equal(data.alerts.length, data.lowStockCandidates.length)
  data.alerts.forEach(alert => {
    const candidate = data.lowStockCandidates.find(item => item.id === alert.id)!
    assert.equal(candidate.sku, data.products.find(product => product.id === alert.productId)!.sku)
    assert.equal(candidate.location, data.warehouses.find(warehouse => warehouse.id === alert.warehouseId)!.name)
  })
})

test('REAL P04 validation excludes fictional price fields and validates API reference IDs', () => {
  const input = draft()
  input.lines[0].unitPriceLkr = ''
  assert.deepEqual(validateRealDraft(input, workspaceData), {})
  assert.equal(validateRealDraft({ ...input, supplierId: 'unknown' }, workspaceData).supplierId, 'Select an available supplier.')
})

test('REAL Purchasing service sends authenticated API requests and never falls back to fixtures', async () => {
  const originalFetch = globalThis.fetch
  const requests: { url: string; authorization: string | null }[] = []
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ url: String(input), authorization: new Headers(init?.headers).get('Authorization') })
    if (String(input).endsWith('/references') && requests.length > 2) return new Response(JSON.stringify({ title: 'Unavailable' }), { status: 503 })
    if (String(input).endsWith('/references')) return new Response(JSON.stringify({ suppliers: [], warehouses: [], products: [], isDevelopmentSample: true }), { status: 200 })
    if (String(input).endsWith('/drafts')) return new Response('[]', { status: 200 })
    return new Response(JSON.stringify({ title: 'Unavailable' }), { status: 503 })
  }) as typeof fetch
  try {
    const service = createRealPurchasingService('test-access-token')
    const snapshot = await service.getWorkspace()
    assert.equal(snapshot.data.orders.length, 0)
    assert.equal(requests.length, 2)
    assert.ok(requests.every(request => request.authorization === 'Bearer test-access-token'))
    await assert.rejects(createRealPurchasingService('test-access-token').getReferenceChoices(),
      error => error instanceof PurchasingApiError && error.status === 503)
  } finally {
    globalThis.fetch = originalFetch
  }
})
test('draft validation uses exact cents and rejects invalid dates, quantities, duplicate products, and references', () => {
  assert.deepEqual(validateDraft(draft(), workspaceData), {})
  assert.equal(draftSubtotal(draft()), 370.35)
  for (const price of ['', '-1', 'NaN', '1.001', '1e2', '0', '99999999999']) assert.equal(priceToCents(price), null)
  for (const quantity of ['0', '-1', '1.5', '1000001', 'abc']) assert.ok(Object.keys(validateDraft({ ...draft(), lines: [{ ...draft().lines[0], quantity }] }, workspaceData)).length)
  assert.ok(validateDraft({ ...draft(), expectedOn: '2026-02-30' }, workspaceData).expectedOn)
  assert.ok(validateDraft({ ...draft(), supplierId: 'unknown' }, workspaceData).supplierId)
  assert.ok(Object.keys(validateDraft({ ...draft(), lines: [draft().lines[0], draft().lines[0]] }, workspaceData)).length)
})
test('save/edit/restore/reset support drafts only and preserve other modules', async () => {
  const storage = memory(), service = createDemoWorkspaceService(() => storage)
  const saved = await service.saveDraft(draft())
  assert.equal(saved.order.status, 'Draft'); assert.equal(saved.order.totalLkr, 370.35)
  assert.equal(saved.order.supplierResponse, null); assert.deepEqual(saved.order.deliveries, [])
  const changed = await service.saveDraft({ ...draft(), id: saved.order.id, notes: 'Updated' })
  assert.equal(changed.order.reference, saved.order.reference)
  await service.saveReviewNote(workspaceData.proposals[0].id, 'Review only')
  const restored = await createDemoWorkspaceService(() => storage).getWorkspace()
  assert.equal(restored.data.orders.length, workspaceData.orders.length + 1)
  assert.equal(restored.data.orders[0].notes, 'Updated')
  assert.equal(restored.data.reviewNotes[workspaceData.proposals[0].id], 'Review only')
  restored.data.orders.length = 0
  assert.ok((await service.getWorkspace()).data.orders.length)
  await assert.rejects(service.saveDraft({ ...draft(), id: workspaceData.orders.find(item => item.status !== 'Draft')!.id }), /Only existing Draft/)
  const reset = await service.resetDemoData()
  assert.equal(reset.data.orders.length, workspaceData.orders.length)
  assert.equal(storage.getItem(PURCHASING_STORAGE_KEY), null); assert.equal(storage.getItem('another-module'), 'preserve')
})
test('invalid restored data is ignored without overwriting and requires explicit reset', async () => {
  for (const raw of ['invalid JSON', JSON.stringify({ version: 99, drafts: [], reviewNotes: {} })]) {
    const storage = memory(); storage.setItem(PURCHASING_STORAGE_KEY, raw)
    const service = createDemoWorkspaceService(() => storage)
    assert.match((await service.getWorkspace()).storageWarning!, /invalid|another version/)
    await service.saveDraft(draft()); assert.equal(storage.getItem(PURCHASING_STORAGE_KEY), raw)
    await service.resetDemoData(); assert.equal((await service.getWorkspace()).storageWarning, null)
  }
  const storage = memory(), service = createDemoWorkspaceService(() => storage)
  await service.saveDraft(draft())
  const saved = JSON.parse(storage.getItem(PURCHASING_STORAGE_KEY)!)
  saved.drafts[0].input.supplierId = 'unknown'; storage.setItem(PURCHASING_STORAGE_KEY, JSON.stringify(saved))
  assert.ok((await createDemoWorkspaceService(() => storage).getWorkspace()).storageWarning)
})
test('storage failures preserve usable in-memory data and expose warnings', async () => {
  const storage = memory(); storage.setItem = () => { throw new Error('quota') }
  const service = createDemoWorkspaceService(() => storage)
  assert.match((await service.saveDraft(draft())).storageWarning!, /Could not save/)
  assert.equal((await service.getWorkspace()).data.orders.length, workspaceData.orders.length + 1)
  storage.removeItem = () => { throw new Error('denied') }
  assert.match((await service.resetDemoData()).storageWarning!, /could not be cleared/)
  const unreadable = createDemoWorkspaceService(() => { throw new Error('denied') })
  assert.match((await unreadable.getWorkspace()).storageWarning!, /unavailable/)
  assert.ok((await unreadable.saveDraft(draft())).storageWarning)
})
test('DEMO never fetches; every REAL operation fails explicitly with no fallback', async () => {
  const original = globalThis.fetch
  globalThis.fetch = () => { throw new Error('Unexpected network request') }
  try {
    await createDemoWorkspaceService(() => memory()).getWorkspace()
    const real = createWorkspaceService('real')
    for (const operation of [() => real.getWorkspace(), () => real.saveDraft(draft()), () => real.saveReviewNote('test', ''), () => real.resetDemoData()]) await assert.rejects(operation(), /API is not connected/)
  } finally { globalThis.fetch = original }
})
test('CSV safely quotes content and neutralizes spreadsheet formulas; routes accept only known screens', () => {
  assert.equal(csvText([['A,"B', '=SUM(A1)', ' @x', 3, null]]), '\uFEFF"A,""B","\'=SUM(A1)","\' @x","3",""')
  assert.deepEqual(parsePurchasingRoute('#/purchasing/INVALID?password=secret'), { screen: 'P01' })
  const route = { screen: 'P04' as const, productId: 'prod-01', warehouseId: 'wh-01' }
  assert.deepEqual(parsePurchasingRoute(routeHash(route)), route)
})

test('the storage limit also counts first-time fixture overrides without invalidating saved data', async () => {
  const storage = memory(), service = createDemoWorkspaceService(() => storage)
  let savedId = ''
  for (let i = 0; i < 100; i++) savedId = (await service.saveDraft(draft())).order.id
  const fixture = workspaceData.orders.find(order => order.status === 'Draft')!
  await assert.rejects(service.saveDraft({ ...draft(), id: fixture.id }), /100 saved drafts/)
  await service.saveDraft({ ...draft(), id: savedId, notes: 'Existing slot remains editable' })
  const restored = await createDemoWorkspaceService(() => storage).getWorkspace()
  assert.equal(restored.storageWarning, null)
  assert.equal(restored.data.orders.length, workspaceData.orders.length + 100)
})
test('weekly activity keeps future drafts and earlier records consistent with the record count', () => {
  const orders = [...workspaceData.orders, { ...workspaceData.orders[0], id: 'future-draft', createdOn: '2027-01-05' }]
  const weeks = getWeeklyOrderCounts({ ...workspaceData, orders })
  assert.equal(weeks.reduce((count, week) => count + week.count, 0), orders.length)
})

test('dashboard queue filters match the same explicit record flags as their counts', () => {
  assert.equal(ordersForQueue(workspaceData.orders, 'review').length, 5)
  assert.equal(ordersForQueue(workspaceData.orders, 'replies').length, 3)
  assert.equal(ordersForQueue(workspaceData.orders, 'receipts').length, 3)
  assert.ok(ordersForQueue(workspaceData.orders, 'replies').every(order => order.supplierResponse !== null))
  assert.deepEqual(parsePurchasingRoute('#/purchasing/P08?queue=unknown'), { screen: 'P08' })
  assert.deepEqual(parsePurchasingRoute(routeHash({ screen: 'P08', queue: 'review' })), { screen: 'P08', queue: 'review' })
})

test('every accepted draft input is restorable, including source-reference limits', async () => {
  const storage = memory(), service = createDemoWorkspaceService(() => storage)
  await assert.rejects(service.saveDraft({ ...draft(), sourceReference: 'x'.repeat(101) }), /Check the draft details/)
  await service.saveDraft({ ...draft(), sourceReference: 'x'.repeat(100) })
  assert.equal((await createDemoWorkspaceService(() => storage).getWorkspace()).storageWarning, null)
})
test('restoration rejects impossible timestamps without changing stored content', async () => {
  const storage = memory(), service = createDemoWorkspaceService(() => storage)
  await service.saveDraft(draft())
  const data = JSON.parse(storage.getItem(PURCHASING_STORAGE_KEY)!)
  data.drafts[0].createdAt = '2026-02-30T09:00:00Z'
  storage.setItem(PURCHASING_STORAGE_KEY, JSON.stringify(data))
  assert.ok((await createDemoWorkspaceService(() => storage).getWorkspace()).storageWarning)
})
