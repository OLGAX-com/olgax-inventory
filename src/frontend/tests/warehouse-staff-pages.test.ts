import assert from 'node:assert/strict'
import test from 'node:test'
import type { InboundPurchaseOrderApi } from '../src/services/api/warehouseApiTypes'
import {
  exceptionDraftError,
  toExceptionInput,
} from '../src/modules/warehouse-staff/components/exceptions/exceptionReport.ts'
import {
  alertDestination,
  filterKpis,
  reportedBatches,
} from '../src/modules/warehouse-staff/components/kpi/staffKpi.ts'
import {
  openLines,
  readOrderLines,
  readRequestLine,
} from '../src/modules/warehouse-staff/components/operations/receiptLines.ts'
import {
  filterFindings,
  needsEvidence,
  summariseFindings,
} from '../src/modules/warehouse-staff/components/sop/findingRules.ts'
import { initialProducts } from '../src/modules/warehouse-staff/data/demo/products.ts'
import { initialSopFindings } from '../src/modules/warehouse-staff/data/demo/sop.ts'
import {
  demoExceptionDraft,
  initialExceptions,
} from '../src/modules/warehouse-staff/data/demo/work.ts'
import { deriveStaffKpiInputs } from '../src/modules/warehouse/kpi/kpiDataAdapters.ts'
import {
  buildDemoDashboard,
  defaultKpiDefinitions,
} from '../src/modules/warehouse/kpi/kpiService.ts'

const product = initialProducts[0]

test('an exception report needs a product, a batch, a whole quantity and a message', () => {
  assert.equal(exceptionDraftError(demoExceptionDraft, product), '')
  assert.match(exceptionDraftError(demoExceptionDraft, undefined), /inventory item/)
  assert.match(exceptionDraftError({ ...demoExceptionDraft, batch: ' ' }, product), /Batch/)
  for (const quantity of ['', '0', '-1', '1.5', 'abc'])
    assert.match(exceptionDraftError({ ...demoExceptionDraft, quantity }, product), /quantity/)
  assert.match(exceptionDraftError({ ...demoExceptionDraft, note: '' }, product), /Message/)
})

test('an exception report uses the stored location and trimmed text', () => {
  const input = toExceptionInput({ ...demoExceptionDraft, batch: ' B-1 ', note: ' Wet ' }, product)
  assert.deepEqual([input.batch, input.note, input.qty], ['B-1', 'Wet', 12])
  assert.equal(input.location, `${product.zone} / ${product.bin}`)
})

test('SOP findings are counted by what staff must do next', () => {
  const summary = summariseFindings(initialSopFindings)
  assert.equal(summary.openActions.length, 3)
  assert.equal(summary.warnings.length, 2)
  assert.equal(summary.awaitingReview.length, 1)
  assert.equal(summary.verified.length, 2)
  assert.equal(initialSopFindings.filter(needsEvidence).length, 4)
})

test('SOP findings are filtered by text, department and status together', () => {
  const all = { search: '', department: 'All', status: 'All' } as const
  assert.equal(filterFindings(initialSopFindings, all).length, initialSopFindings.length)
  const meat = filterFindings(initialSopFindings, { ...all, department: 'Meat & Seafood' })
  assert.deepEqual(
    filterFindings(meat, { ...all, status: 'Awaiting admin review' }).map(({ id }) => id),
    ['SOP-F-04'],
  )
  assert.equal(filterFindings(meat, { ...all, search: 'leakage' }).length, 1)
})

test('received order lines skip empty quantities and closed lines', () => {
  const line = { productName: 'Rice', orderedQty: 10, receivedQty: 4, unit: 'kg' }
  const order = {
    lines: [
      { ...line, productCode: 'A' },
      { ...line, productCode: 'B' },
      { ...line, productCode: 'C', receivedQty: 10 },
    ],
  } as InboundPurchaseOrderApi
  const open = openLines(order)
  assert.deepEqual(
    open.map(({ productCode }) => productCode),
    ['A', 'B'],
  )
  const lines = readOrderLines(
    new Map([
      ['qty-A', '6'],
      ['batch-A', 'N1'],
      ['qty-B', ''],
    ]),
    open,
  )
  assert.deepEqual(lines, [
    { sku: 'A', productName: 'Rice', orderedQty: 10, receivedQty: 6, batchNumber: 'N1' },
  ])
  assert.deepEqual(openLines(undefined), [])
})

test('a replenishment receipt needs a known product', () => {
  const form = new Map([
    ['sku', product.sku],
    ['ordered', '5'],
    ['received', '3'],
  ])
  assert.equal(readRequestLine(form, initialProducts)[0].receivedQty, 3)
  assert.deepEqual(readRequestLine(new Map([['sku', 'unknown']]), initialProducts), [])
})

test('the shift view hides KPIs that floor staff cannot influence', () => {
  const { inputs } = deriveStaffKpiInputs(initialProducts, [], [], [], [])
  const period = { preset: 'daily', customFrom: '', customTo: '', warehouseId: 'WH_001' } as const
  const { metrics } = buildDemoDashboard(defaultKpiDefinitions, inputs, period, 0)
  const all = { scope: 'all_warehouse', status: 'All', search: '' } as const
  assert.equal(filterKpis(metrics, all).length, metrics.length)
  assert.equal(filterKpis(metrics, { ...all, scope: 'shift_focus' }).length, 8)
  assert.equal(filterKpis(metrics, { ...all, search: 'picking accuracy' }).length, 1)
  assert.equal(alertDestination('wastage_rate').page, 'exceptions')
})

test('the expiry monitor lists only damage and expiry reports', () => {
  const missing = { ...initialExceptions[0], id: 'other', type: 'Missing' }
  const items = reportedBatches([...initialExceptions, missing])
  assert.equal(items.length, initialExceptions.length)
  assert.equal(items[0].colour, 'red')
})
