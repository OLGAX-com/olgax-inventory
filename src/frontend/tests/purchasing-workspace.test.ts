import test from 'node:test'
import assert from 'node:assert/strict'
import { workspaceData } from '../src/modules/purchasing/data/mocks/workspaceData.ts'
import {
  createDemoWorkspaceService,
  createWorkspaceService,
  PURCHASING_STORAGE_KEY,
} from '../src/modules/purchasing/services/workspaceService.ts'
import {
  validateDraft,
  validateRealDraft,
  draftSubtotal,
  priceToCents,
} from '../src/modules/purchasing/utils/drafts.ts'
import {
  createRealPurchasingService,
  PurchasingApiError,
} from '../src/modules/purchasing/services/realPurchasingService.ts'
import {
  csvText,
  parsePurchasingRoute,
  routeHash,
  ordersForQueue,
} from '../src/modules/purchasing/utils/workspace.ts'
import { getWeeklyOrderCounts } from '../src/modules/purchasing/utils/dashboard.ts'
import {
  filterRealDrafts,
  getRealDraftMetrics,
} from '../src/modules/purchasing/utils/realDashboard.ts'
import {
  draftReportCsvRows,
  filterDraftsByDatePeriod,
  getDraftActivityReport,
} from '../src/modules/purchasing/utils/draftReports.ts'
import {
  draftHistoryCsvRows,
  getDraftHistory,
} from '../src/modules/purchasing/utils/draftHistory.ts'
import {
  compareDecimalStrings,
  filterQuotationActivity,
  getCompatibleQuotationGroups,
  getQuotationActivityReport,
  purchasingActivityCsvRows,
  sumDecimalStrings,
} from '../src/modules/purchasing/utils/quotationActivity.ts'
import { businessToday } from '../src/modules/purchasing/utils/businessDate.ts'
import type { DraftInput } from '../src/modules/purchasing/types/domain.ts'

const draft = (): DraftInput => ({
  supplierId: 'sup-01',
  warehouseId: workspaceData.warehouses[0].id,
  expectedOn: '',
  notes: 'Fictional test draft',
  lines: [{ productId: workspaceData.products[0].id, quantity: '3', unitPriceLkr: '123.45' }],
})
function memory() {
  const values = new Map<string, string>([['another-module', 'preserve']])
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value)
    },
    removeItem: (key: string) => {
      values.delete(key)
    },
  }
}
test('workspace fixture references, totals, receipts, and counts are coherent', () => {
  const data = workspaceData
  for (const order of data.orders) {
    assert.ok(data.suppliers.some((item) => item.id === order.supplierId))
    assert.ok(data.warehouses.some((item) => item.id === order.warehouseId))
    assert.equal(
      Math.round(order.totalLkr * 100),
      order.lines.reduce((sum, line) => sum + priceToCents(line.unitPriceLkr)! * line.quantity, 0),
    )
    for (const line of order.lines) {
      assert.ok(data.products.some((item) => item.id === line.productId))
      assert.ok(line.receivedQuantity === null || line.receivedQuantity <= line.quantity)
    }
  }
  for (const record of [...data.alerts, ...data.proposals]) {
    assert.ok(data.products.some((item) => item.id === record.productId))
    assert.ok(data.warehouses.some((item) => item.id === record.warehouseId))
  }
  for (const offer of data.offers) {
    assert.ok(data.suppliers.some((item) => item.id === offer.supplierId))
    assert.ok(data.products.some((item) => item.id === offer.productId))
  }
  assert.equal(data.orders.filter((item) => item.outstanding).length, 12)
  assert.equal(data.alerts.length, data.lowStockCandidates.length)
  data.alerts.forEach((alert) => {
    const candidate = data.lowStockCandidates.find((item) => item.id === alert.id)!
    assert.equal(
      candidate.sku,
      data.products.find((product) => product.id === alert.productId)!.sku,
    )
    assert.equal(
      candidate.location,
      data.warehouses.find((warehouse) => warehouse.id === alert.warehouseId)!.name,
    )
  })
})

test('REAL P04 validation excludes fictional price fields and validates API reference IDs', () => {
  const input = draft()
  input.lines[0].unitPriceLkr = ''
  assert.deepEqual(validateRealDraft(input, workspaceData), {})
  assert.equal(
    validateRealDraft({ ...input, supplierId: 'unknown' }, workspaceData).supplierId,
    'Select an available supplier.',
  )
})

test('a real draft accepts each product only once', () => {
  const [coffee, oil] = workspaceData.products
  const line = (productId: string) => ({ productId, quantity: '1', unitPriceLkr: '' })
  const withLines = (...ids: string[]) =>
    validateRealDraft({ ...draft(), lines: ids.map(line) }, workspaceData)
  assert.deepEqual(withLines(coffee.id, oil.id), {})
  assert.deepEqual(withLines(coffee.id, oil.id, coffee.id), {
    'lines.2.productId': 'This product is already in the order. Use one line for each product.',
  })
  assert.deepEqual(withLines('', ''), {
    'lines.0.productId': 'Select an available product.',
    'lines.1.productId': 'Select an available product.',
  })
})

test('a real draft rejects a past or malformed delivery date', () => {
  const dateError = (expectedOn: string) =>
    validateRealDraft({ ...draft(), expectedOn }, workspaceData, '2026-12-25').expectedOn
  assert.equal(dateError('2026-12-24'), 'Expected delivery date cannot be in the past.')
  assert.equal(dateError('2026-12-25'), undefined)
  assert.equal(dateError('2026-12-26'), undefined)
  assert.equal(dateError(''), undefined)
  assert.equal(dateError('2026-02-31'), 'Enter a valid delivery date.')
})

test('the business date changes at midnight in Sri Lanka, not at midnight UTC', () => {
  assert.equal(businessToday(new Date('2026-12-25T18:29:59Z')), '2026-12-25')
  assert.equal(businessToday(new Date('2026-12-25T18:30:00Z')), '2026-12-26')
})

test('REAL draft dashboard filters only persisted Draft records and derives truthful counts', () => {
  const data = structuredClone(workspaceData)
  const drafts = data.orders.filter((order) => order.status === 'Draft')
  assert.deepEqual(filterRealDrafts(data, ''), drafts)
  assert.ok(
    filterRealDrafts(data, drafts[0].reference.toLowerCase()).every(
      (order) => order.reference === drafts[0].reference,
    ),
  )
  assert.ok(
    filterRealDrafts(data, '', drafts[0].supplierId).every(
      (order) => order.supplierId === drafts[0].supplierId,
    ),
  )
  assert.deepEqual(getRealDraftMetrics(data), {
    draftCount: drafts.length,
    lineCount: drafts.reduce((sum, order) => sum + order.lines.length, 0),
    supplierCount: new Set(drafts.map((order) => order.supplierId)).size,
  })
})

test('REAL P03 reports only filtered Draft API records and exports no financial estimates', () => {
  const data = structuredClone(workspaceData)
  const report = getDraftActivityReport(data, { month: '', supplierId: '', search: '' })
  assert.deepEqual(
    report.orders,
    data.orders.filter((order) => order.status === 'Draft'),
  )
  assert.equal(report.draftCount, report.orders.length)
  assert.equal(
    report.lineCount,
    report.orders.reduce((sum, order) => sum + order.lines.length, 0),
  )
  assert.equal(
    report.quantity,
    report.orders.reduce(
      (sum, order) => sum + order.lines.reduce((lineSum, line) => lineSum + line.quantity, 0),
      0,
    ),
  )
  const selected = report.orders[0]
  const filtered = getDraftActivityReport(data, {
    month: selected.createdOn.slice(0, 7),
    supplierId: selected.supplierId,
    search: selected.reference.toLowerCase(),
  })
  assert.deepEqual(filtered.orders, [selected])
  const rows = draftReportCsvRows(filtered.orders, data)
  assert.match(String(rows[0][0]), /Draft activity.*not spend/)
  assert.deepEqual(rows[1], [
    'PO reference',
    'Supplier',
    'Warehouse',
    'Created',
    'Lines',
    'Quantity',
    'Status',
  ])
  assert.ok(!JSON.stringify(rows).includes('LKR'))
})

test('REAL P03 applies the saved date period inclusively by UTC order date', () => {
  const data = structuredClone(workspaceData)
  const drafts = data.orders.filter((order) => order.status === 'Draft')
  drafts[0].createdOn = '2026-11-04'
  drafts[1].createdOn = '2026-11-03'
  drafts[2].createdOn = '2026-12-04'
  const recent = filterDraftsByDatePeriod(data, 30, new Date('2026-12-04T18:00:00Z'))
  assert.deepEqual(
    recent.orders.map((order) => order.reference),
    [drafts[0].reference, drafts[2].reference],
  )
  assert.equal(filterDraftsByDatePeriod(data, null).orders, data.orders)
})

test('REAL quotation activity filters supplier, month, and searchable recorded fields', () => {
  const quote = (
    id: string,
    supplierExternalId: string,
    currencyCode: string,
    unitSnapshot: string,
  ) => ({
    id,
    reference: `PQC-${id}`,
    supplierExternalId,
    supplierNameSnapshot: `Supplier ${supplierExternalId}`,
    externalQuotationReference: `EXT-${id}`,
    quotationDate: '2026-12-03',
    validFrom: null,
    validUntil: '2026-12-20',
    currencyCode,
    notes: 'Rice quotation',
    createdAtUtc: '2026-12-04T10:00:00Z',
    updatedAtUtc: '2026-12-04T10:00:00Z',
    revision: 1,
    lines: [
      {
        lineNumber: 1,
        productExternalId: 'prod-rice',
        productCodeSnapshot: 'RICE-01',
        productNameSnapshot: 'Red rice',
        unitSnapshot,
        quotedQuantity: '10.125',
        unitPrice: '250.50',
        availableQuantity: '8.5',
      },
    ],
  })
  const quotations = [
    quote('1', 'SUP-1', 'LKR', 'kg'),
    quote('2', 'SUP-2', 'LKR', 'KG'),
    quote('3', 'SUP-3', 'USD', 'kg'),
  ]
  assert.deepEqual(
    filterQuotationActivity(quotations, {
      month: '2026-12',
      supplierId: 'SUP-2',
      search: 'RED RICE',
    }).map((item) => item.id),
    ['2'],
  )
  assert.deepEqual(
    filterQuotationActivity(quotations, { month: '2026-11', supplierId: '', search: '' }),
    [],
  )
  assert.deepEqual(
    filterQuotationActivity(quotations, { month: '', supplierId: '', search: 'ext-3' }).map(
      (item) => item.id,
    ),
    ['3'],
  )
  assert.deepEqual(getQuotationActivityReport(quotations), {
    quotations,
    quotationCount: 3,
    productCount: 1,
    lineCount: 3,
    quantity: '30.375',
  })
})

test('REAL quotation comparisons require matching product, unit, and currency and do not select a winner', () => {
  const quotation = (
    id: string,
    productExternalId: string,
    unitSnapshot: string,
    currencyCode: string,
  ) => ({
    id,
    reference: `PQC-${id}`,
    supplierExternalId: `SUP-${id}`,
    supplierNameSnapshot: `Supplier ${id}`,
    externalQuotationReference: null,
    quotationDate: '2026-12-03',
    validFrom: null,
    validUntil: null,
    currencyCode,
    notes: null,
    createdAtUtc: '2026-12-04T10:00:00Z',
    updatedAtUtc: '2026-12-04T10:00:00Z',
    revision: 1,
    lines: [
      {
        lineNumber: 1,
        productExternalId,
        productCodeSnapshot: productExternalId,
        productNameSnapshot: productExternalId,
        unitSnapshot,
        quotedQuantity: '1',
        unitPrice: id === '1' ? '250.50' : '251.5',
        availableQuantity: null,
      },
    ],
  })
  const groups = getCompatibleQuotationGroups([
    quotation('1', 'P1', 'kg', 'LKR'),
    quotation('2', 'P1', 'KG', 'lkr'),
    quotation('3', 'P2', 'kg', 'LKR'),
    quotation('4', 'P1', 'box', 'LKR'),
    quotation('5', 'P1', 'kg', 'USD'),
  ])
  assert.equal(groups.length, 1)
  assert.deepEqual(
    groups[0].offers.map((item) => item.quotation.id),
    ['1', '2'],
  )
  assert.equal(compareDecimalStrings('250.50', '251.5'), -1)
  assert.equal(compareDecimalStrings('invalid', '1'), null)
})

test('REAL quotation CSV includes persisted quotation fields without financial totals', () => {
  const quotation = {
    id: 'quote-1',
    reference: 'PQC-1',
    supplierExternalId: 'SUP-1',
    supplierNameSnapshot: 'Fictional Supplier',
    externalQuotationReference: 'EXT-1',
    quotationDate: '2026-12-03',
    validFrom: null,
    validUntil: null,
    currencyCode: 'LKR',
    notes: null,
    createdAtUtc: '2026-12-04T10:00:00Z',
    updatedAtUtc: '2026-12-04T10:00:00Z',
    revision: 1,
    lines: [
      {
        lineNumber: 1,
        productExternalId: 'P1',
        productCodeSnapshot: 'RICE-1',
        productNameSnapshot: 'Red rice',
        unitSnapshot: 'kg',
        quotedQuantity: '2.5',
        unitPrice: '250.50',
        availableQuantity: null,
      },
    ],
  }
  assert.equal(sumDecimalStrings(['0.1', '0.2', '1.25']), '1.55')
  const rows = purchasingActivityCsvRows([], workspaceData, [quotation])
  assert.ok(JSON.stringify(rows).includes('Quoted unit price'))
  assert.ok(JSON.stringify(rows).includes('250.50'))
  assert.deepEqual(rows.slice(4, 6), [
    [
      'Saved quotation count',
      'Distinct product references',
      'Quoted line count',
      'Quoted quantity total',
    ],
    [1, 1, 1, '2.5'],
  ])
  assert.match(String(rows[0][0]), /no spend or savings calculated/i)
})

test('REAL P08 shows only persisted Drafts with current timestamps and exports no inferred history or spend', () => {
  const data = structuredClone(workspaceData)
  const drafts = data.orders.filter((order) => order.status === 'Draft')
  drafts.forEach((order, index) => {
    order.createdAtUtc = `${order.createdOn}T08:00:00Z`
    order.updatedAtUtc = `${order.createdOn}T${String(9 + index).padStart(2, '0')}:30:00Z`
    order.revision = index + 1
  })
  const history = getDraftHistory(data, { month: '', supplierId: '', search: '' })
  assert.equal(history.length, drafts.length)
  assert.equal(
    history[0].updatedAtUtc,
    [...drafts]
      .map((order) => order.updatedAtUtc)
      .sort()
      .at(-1),
  )
  assert.ok(history.every((order) => order.status === 'Draft'))

  const selected = history[0]
  assert.deepEqual(
    getDraftHistory(data, {
      month: selected.createdOn.slice(0, 7),
      supplierId: selected.supplierId,
      search: selected.reference.toLowerCase(),
    }),
    [selected],
  )
  const revision = {
    id: 'revision-1',
    purchaseOrderId: selected.id,
    reference: selected.reference,
    revision: 1,
    status: 'Draft' as const,
    supplierId: selected.supplierId,
    supplierName: 'Fictional Supplier',
    warehouseId: selected.warehouseId,
    warehouseName: selected.warehouse,
    orderCreatedAtUtc: `${selected.createdOn}T08:00:00Z`,
    expectedDeliveryDate: null,
    notes: null,
    changedByUsername: 'fictional-user',
    changedAtUtc: `${selected.createdOn}T08:00:00Z`,
    changes: ['Draft created'],
    lines: [
      {
        lineNumber: 1,
        productId: 'prd-1',
        productCode: 'SKU-1',
        productName: 'Fictional Product',
        unit: 'case',
        quantity: 3,
      },
    ],
  }
  const rows = draftHistoryCsvRows([selected], data, [revision])
  assert.deepEqual(rows[2], [
    'PO reference',
    'Supplier',
    'Warehouse',
    'Created UTC',
    'Last saved UTC',
    'Current revision',
    'Lines',
    'Quantity',
    'Status',
  ])
  assert.equal(rows[3][5], selected.revision)
  assert.equal(rows[3][6], selected.lines.length)
  assert.ok(!JSON.stringify(rows).includes('LKR'))
  assert.match(String(rows[0][0]), /no unrecorded or inferred data/)
  assert.deepEqual(rows[5], [
    'PO reference',
    'Revision',
    'Saved by',
    'Changed at UTC',
    'Changes',
    'Supplier',
    'Warehouse',
    'Expected delivery',
    'Notes',
    'Line number',
    'Product',
    'Product code',
    'Quantity',
    'Unit',
  ])
  assert.ok(JSON.stringify(rows).includes('fictional-user'))
})

test('REAL Purchasing service sends authenticated API requests and never falls back to fixtures', async () => {
  const originalFetch = globalThis.fetch
  const requests: { url: string; authorization: string | null }[] = []
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({
      url: String(input),
      authorization: new Headers(init?.headers).get('Authorization'),
    })
    if (String(input).endsWith('/references') && requests.length > 3)
      return new Response(JSON.stringify({ title: 'Unavailable' }), { status: 503 })
    if (String(input).endsWith('/references'))
      return new Response(
        JSON.stringify({ suppliers: [], warehouses: [], products: [], isDevelopmentSample: true }),
        { status: 200 },
      )
    if (String(input).endsWith('/drafts')) return new Response('[]', { status: 200 })
    if (String(input).endsWith('/revisions')) return new Response('[]', { status: 200 })
    return new Response(JSON.stringify({ title: 'Unavailable' }), { status: 503 })
  }) as typeof fetch
  try {
    const service = createRealPurchasingService('test-access-token')
    const snapshot = await service.getWorkspace()
    assert.equal(snapshot.data.orders.length, 0)
    assert.deepEqual(snapshot.data.proposals, [])
    assert.equal(requests.length, 2)
    assert.ok(requests.every((request) => request.authorization === 'Bearer test-access-token'))
    assert.deepEqual(await service.getRevisionHistory('draft-1'), [])
    assert.match(requests[2].url, /\/drafts\/draft-1\/revisions$/)
    assert.equal(requests[2].authorization, 'Bearer test-access-token')
    await assert.rejects(
      createRealPurchasingService('test-access-token').getReferenceChoices(),
      (error) => error instanceof PurchasingApiError && error.status === 503,
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('REAL P06 quotation service uses authenticated APIs and preserves decimal strings without demo fallback', async () => {
  const originalFetch = globalThis.fetch
  const requests: { url: string; method: string; authorization: string | null; body?: string }[] =
    []
  const saved = {
    id: 'quote-1',
    reference: 'PQC-00000001',
    supplierExternalId: 'SUP-EXT-1',
    supplierNameSnapshot: 'Supplier snapshot',
    externalQuotationReference: 'EXT-QUO-9',
    quotationDate: '2026-12-03',
    validFrom: null,
    validUntil: '2026-12-20',
    currencyCode: 'LKR',
    notes: null,
    createdAtUtc: '2026-12-03T12:00:00Z',
    updatedAtUtc: '2026-12-03T12:00:00Z',
    revision: 1,
    lines: [
      {
        lineNumber: 1,
        productExternalId: 'PROD-EXT-1',
        productCodeSnapshot: 'SKU-1',
        productNameSnapshot: 'Product snapshot',
        unitSnapshot: 'case',
        quotedQuantity: '12.500',
        unitPrice: '123.4567',
        availableQuantity: '8.000',
      },
    ],
  }
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({
      url: String(input),
      method: init?.method ?? 'GET',
      authorization: new Headers(init?.headers).get('Authorization'),
      body: init?.body?.toString(),
    })
    if (requests.at(-1)?.method === 'POST')
      return new Response(JSON.stringify(saved), { status: 201 })
    if (requests.at(-1)?.url.includes('/history')) return new Response('[]', { status: 200 })
    return new Response(JSON.stringify([saved]), { status: 200 })
  }) as typeof fetch
  try {
    const service = createRealPurchasingService('test-access-token')
    const quotes = await service.getQuotations({
      search: 'rice',
      supplierId: 'SUP-EXT-1',
      currency: 'LKR',
    })
    assert.equal(quotes[0].lines[0].unitPrice, '123.4567')
    assert.match(
      requests[0].url,
      /\/api\/purchasing\/quotations\?search=rice&supplierId=SUP-EXT-1&currency=LKR$/,
    )
    assert.deepEqual(await service.getQuotationHistory('quote-1'), [])
    assert.match(requests[1].url, /\/api\/purchasing\/quotations\/quote-1\/history$/)
    const created = await service.saveQuotation({
      supplierExternalId: 'SUP-EXT-1',
      supplierNameSnapshot: 'Supplier snapshot',
      externalQuotationReference: null,
      quotationDate: '2026-12-03',
      validFrom: null,
      validUntil: null,
      currencyCode: 'LKR',
      notes: null,
      lines: [
        {
          productExternalId: 'PROD-EXT-1',
          productCodeSnapshot: 'SKU-1',
          productNameSnapshot: 'Product snapshot',
          unitSnapshot: 'case',
          quotedQuantity: '12.500',
          unitPrice: '123.4567',
          availableQuantity: '8.000',
        },
      ],
    })
    assert.equal(created.id, 'quote-1')
    assert.equal(requests[2].method, 'POST')
    assert.equal(requests[2].authorization, 'Bearer test-access-token')
    assert.equal(JSON.parse(requests[2].body!).lines[0].unitPrice, '123.4567')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('REAL P10 preferences use user-scoped authenticated API requests without local/demo persistence', async () => {
  const originalFetch = globalThis.fetch
  const requests: { url: string; method: string; authorization: string | null; body?: string }[] =
    []
  const preferences = {
    defaultScreen: 'P06',
    displayDensity: 'compact',
    defaultSearchText: 'supplier query',
    defaultReportPeriodDays: 180,
    notifyOnSupplierResponses: true,
    notifyOnDeliveryUpdates: false,
    notifyOnInvoiceUpdates: false,
    updatedAtUtc: '2026-12-04T12:00:00Z',
    revision: 1,
  } as const
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({
      url: String(input),
      method: init?.method ?? 'GET',
      authorization: new Headers(init?.headers).get('Authorization'),
      body: init?.body?.toString(),
    })
    return new Response(JSON.stringify(preferences), { status: 200 })
  }) as typeof fetch
  try {
    const service = createRealPurchasingService('test-access-token')
    assert.deepEqual(await service.getPurchasingPreferences(), preferences)
    const saved = await service.savePurchasingPreferences({
      defaultScreen: preferences.defaultScreen,
      displayDensity: preferences.displayDensity,
      defaultSearchText: preferences.defaultSearchText,
      defaultReportPeriodDays: preferences.defaultReportPeriodDays,
      notifyOnSupplierResponses: preferences.notifyOnSupplierResponses,
      notifyOnDeliveryUpdates: preferences.notifyOnDeliveryUpdates,
      notifyOnInvoiceUpdates: preferences.notifyOnInvoiceUpdates,
      revision: 0,
    })
    assert.equal(saved.displayDensity, 'compact')
    assert.deepEqual(
      requests.map((item) => [item.url, item.method]),
      [
        ['/api/purchasing/preferences', 'GET'],
        ['/api/purchasing/preferences', 'PUT'],
      ],
    )
    assert.ok(requests.every((item) => item.authorization === 'Bearer test-access-token'))
    assert.equal(JSON.parse(requests[1].body!).revision, 0)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('REAL Draft viewing survives unavailable reference choices without exposing fixtures', async () => {
  const originalFetch = globalThis.fetch
  const savedDraft = {
    id: 'order-1',
    reference: 'POD-000001',
    status: 'Draft',
    supplier: { id: 'supplier-external-1', name: 'Persisted Supplier Snapshot' },
    warehouse: { id: 'warehouse-external-1', name: 'Persisted Warehouse Snapshot' },
    expectedDeliveryDate: null,
    notes: 'Stored note',
    lines: [
      {
        id: 'line-1',
        productId: 'product-external-1',
        productCode: 'SKU-1',
        productName: 'Persisted Product Snapshot',
        unit: 'case',
        quantity: 4,
      },
    ],
    createdAtUtc: '2026-12-01T00:00:00Z',
    updatedAtUtc: '2026-12-01T00:00:00Z',
    revision: 1,
  }
  globalThis.fetch = (async (input: RequestInfo | URL) =>
    String(input).endsWith('/references')
      ? new Response(JSON.stringify({ title: 'Purchasing references unavailable' }), {
          status: 503,
        })
      : new Response(JSON.stringify([savedDraft]), { status: 200 })) as typeof fetch
  try {
    const snapshot = await createRealPurchasingService('test-access-token').getWorkspace()
    assert.equal(snapshot.data.referenceChoicesAvailable, false)
    assert.equal(snapshot.data.orders[0].reference, savedDraft.reference)
    assert.equal(snapshot.data.suppliers[0].name, savedDraft.supplier.name)
    assert.equal(snapshot.data.warehouses[0].name, savedDraft.warehouse.name)
    assert.equal(snapshot.data.products[0].name, savedDraft.lines[0].productName)
    assert.deepEqual(snapshot.data.alerts, [])
  } finally {
    globalThis.fetch = originalFetch
  }
})
test('draft validation uses exact cents and rejects invalid dates, quantities, duplicate products, and references', () => {
  assert.deepEqual(validateDraft(draft(), workspaceData), {})
  assert.equal(draftSubtotal(draft()), 370.35)
  for (const price of ['', '-1', 'NaN', '1.001', '1e2', '0', '99999999999'])
    assert.equal(priceToCents(price), null)
  for (const quantity of ['0', '-1', '1.5', '1000001', 'abc'])
    assert.ok(
      Object.keys(
        validateDraft({ ...draft(), lines: [{ ...draft().lines[0], quantity }] }, workspaceData),
      ).length,
    )
  assert.ok(validateDraft({ ...draft(), expectedOn: '2026-02-30' }, workspaceData).expectedOn)
  assert.ok(validateDraft({ ...draft(), supplierId: 'unknown' }, workspaceData).supplierId)
  assert.ok(
    Object.keys(
      validateDraft({ ...draft(), lines: [draft().lines[0], draft().lines[0]] }, workspaceData),
    ).length,
  )
})
test('save/edit/restore/reset support drafts only and preserve other modules', async () => {
  const storage = memory(),
    service = createDemoWorkspaceService(() => storage)
  const saved = await service.saveDraft(draft())
  assert.equal(saved.order.status, 'Draft')
  assert.equal(saved.order.totalLkr, 370.35)
  assert.equal(saved.order.supplierResponse, null)
  assert.deepEqual(saved.order.deliveries, [])
  const changed = await service.saveDraft({ ...draft(), id: saved.order.id, notes: 'Updated' })
  assert.equal(changed.order.reference, saved.order.reference)
  await service.saveReviewNote(workspaceData.proposals[0].id, 'Review only')
  const restored = await createDemoWorkspaceService(() => storage).getWorkspace()
  assert.equal(restored.data.orders.length, workspaceData.orders.length + 1)
  assert.equal(restored.data.orders[0].notes, 'Updated')
  assert.equal(restored.data.reviewNotes[workspaceData.proposals[0].id], 'Review only')
  restored.data.orders.length = 0
  assert.ok((await service.getWorkspace()).data.orders.length)
  await assert.rejects(
    service.saveDraft({
      ...draft(),
      id: workspaceData.orders.find((item) => item.status !== 'Draft')!.id,
    }),
    /Only existing Draft/,
  )
  const reset = await service.resetDemoData()
  assert.equal(reset.data.orders.length, workspaceData.orders.length)
  assert.equal(storage.getItem(PURCHASING_STORAGE_KEY), null)
  assert.equal(storage.getItem('another-module'), 'preserve')
})
test('invalid restored data is ignored without overwriting and requires explicit reset', async () => {
  for (const raw of [
    'invalid JSON',
    JSON.stringify({ version: 99, drafts: [], reviewNotes: {} }),
  ]) {
    const storage = memory()
    storage.setItem(PURCHASING_STORAGE_KEY, raw)
    const service = createDemoWorkspaceService(() => storage)
    assert.match((await service.getWorkspace()).storageWarning!, /invalid|another version/)
    await service.saveDraft(draft())
    assert.equal(storage.getItem(PURCHASING_STORAGE_KEY), raw)
    await service.resetDemoData()
    assert.equal((await service.getWorkspace()).storageWarning, null)
  }
  const storage = memory(),
    service = createDemoWorkspaceService(() => storage)
  await service.saveDraft(draft())
  const saved = JSON.parse(storage.getItem(PURCHASING_STORAGE_KEY)!)
  saved.drafts[0].input.supplierId = 'unknown'
  storage.setItem(PURCHASING_STORAGE_KEY, JSON.stringify(saved))
  assert.ok((await createDemoWorkspaceService(() => storage).getWorkspace()).storageWarning)
})
test('storage failures preserve usable in-memory data and expose warnings', async () => {
  const storage = memory()
  storage.setItem = () => {
    throw new Error('quota')
  }
  const service = createDemoWorkspaceService(() => storage)
  assert.match((await service.saveDraft(draft())).storageWarning!, /Could not save/)
  assert.equal((await service.getWorkspace()).data.orders.length, workspaceData.orders.length + 1)
  storage.removeItem = () => {
    throw new Error('denied')
  }
  assert.match((await service.resetDemoData()).storageWarning!, /could not be cleared/)
  const unreadable = createDemoWorkspaceService(() => {
    throw new Error('denied')
  })
  assert.match((await unreadable.getWorkspace()).storageWarning!, /unavailable/)
  assert.ok((await unreadable.saveDraft(draft())).storageWarning)
})
test('DEMO never fetches; every REAL operation fails explicitly with no fallback', async () => {
  const original = globalThis.fetch
  globalThis.fetch = () => {
    throw new Error('Unexpected network request')
  }
  try {
    await createDemoWorkspaceService(() => memory()).getWorkspace()
    const real = createWorkspaceService('real')
    for (const operation of [
      () => real.getWorkspace(),
      () => real.saveDraft(draft()),
      () => real.saveReviewNote('test', ''),
      () => real.resetDemoData(),
    ])
      await assert.rejects(operation(), /API is not connected/)
  } finally {
    globalThis.fetch = original
  }
})
test('CSV safely quotes content and neutralizes spreadsheet formulas; routes accept only known screens', () => {
  assert.equal(
    csvText([['A,"B', '=SUM(A1)', ' @x', 3, null]]),
    '\uFEFF"A,""B","\'=SUM(A1)","\' @x","3",""',
  )
  assert.deepEqual(parsePurchasingRoute('#/purchasing/INVALID?password=secret'), { screen: 'P01' })
  const route = { screen: 'P04' as const, productId: 'prod-01', warehouseId: 'wh-01' }
  assert.deepEqual(parsePurchasingRoute(routeHash(route)), route)
  const quotationRoute = {
    screen: 'P06' as const,
    quotationId: 'quote-1',
    supplierId: 'supplier-1',
  }
  assert.deepEqual(parsePurchasingRoute(routeHash(quotationRoute)), quotationRoute)
})

test('the storage limit also counts first-time fixture overrides without invalidating saved data', async () => {
  const storage = memory(),
    service = createDemoWorkspaceService(() => storage)
  let savedId = ''
  for (let i = 0; i < 100; i++) savedId = (await service.saveDraft(draft())).order.id
  const fixture = workspaceData.orders.find((order) => order.status === 'Draft')!
  await assert.rejects(service.saveDraft({ ...draft(), id: fixture.id }), /100 saved drafts/)
  await service.saveDraft({ ...draft(), id: savedId, notes: 'Existing slot remains editable' })
  const restored = await createDemoWorkspaceService(() => storage).getWorkspace()
  assert.equal(restored.storageWarning, null)
  assert.equal(restored.data.orders.length, workspaceData.orders.length + 100)
})
test('weekly activity keeps future drafts and earlier records consistent with the record count', () => {
  const orders = [
    ...workspaceData.orders,
    { ...workspaceData.orders[0], id: 'future-draft', createdOn: '2027-01-05' },
  ]
  const weeks = getWeeklyOrderCounts({ ...workspaceData, orders })
  assert.equal(
    weeks.reduce((count, week) => count + week.count, 0),
    orders.length,
  )
})

test('dashboard queue filters match the same explicit record flags as their counts', () => {
  assert.equal(ordersForQueue(workspaceData.orders, 'review').length, 5)
  assert.equal(ordersForQueue(workspaceData.orders, 'replies').length, 3)
  assert.equal(ordersForQueue(workspaceData.orders, 'receipts').length, 3)
  assert.ok(
    ordersForQueue(workspaceData.orders, 'replies').every(
      (order) => order.supplierResponse !== null,
    ),
  )
  assert.deepEqual(parsePurchasingRoute('#/purchasing/P08?queue=unknown'), { screen: 'P08' })
  assert.deepEqual(parsePurchasingRoute(routeHash({ screen: 'P08', queue: 'review' })), {
    screen: 'P08',
    queue: 'review',
  })
})

test('every accepted draft input is restorable, including source-reference limits', async () => {
  const storage = memory(),
    service = createDemoWorkspaceService(() => storage)
  await assert.rejects(
    service.saveDraft({ ...draft(), sourceReference: 'x'.repeat(101) }),
    /Check the draft details/,
  )
  await service.saveDraft({ ...draft(), sourceReference: 'x'.repeat(100) })
  assert.equal(
    (await createDemoWorkspaceService(() => storage).getWorkspace()).storageWarning,
    null,
  )
})
test('restoration rejects impossible timestamps without changing stored content', async () => {
  const storage = memory(),
    service = createDemoWorkspaceService(() => storage)
  await service.saveDraft(draft())
  const data = JSON.parse(storage.getItem(PURCHASING_STORAGE_KEY)!)
  data.drafts[0].createdAt = '2026-02-30T09:00:00Z'
  storage.setItem(PURCHASING_STORAGE_KEY, JSON.stringify(data))
  assert.ok((await createDemoWorkspaceService(() => storage).getWorkspace()).storageWarning)
})
