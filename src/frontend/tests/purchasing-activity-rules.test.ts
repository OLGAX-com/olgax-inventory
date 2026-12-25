import assert from 'node:assert/strict'
import test from 'node:test'
import type {
  PurchaseOrder,
  PurchasingData,
  PurchasingQuotation,
  PurchasingQuotationHistory,
  PurchasingStockPosition,
} from '../src/modules/purchasing/types/domain.ts'
import type { PortalOrder, Workspace } from '../src/modules/supplier/types/portal.ts'
import { quotationHistoryCsvRows } from '../src/modules/purchasing/utils/draftHistory.ts'
import { activityByMonth } from '../src/modules/purchasing/utils/draftReports.ts'
import {
  activityMonths,
  groupQuotationsBySupplier,
} from '../src/modules/purchasing/utils/quotationActivity.ts'
import {
  countLabel,
  filterDashboardRows,
  getDashboardRows,
  getWorkspaceCounts,
} from '../src/modules/purchasing/utils/realDashboard.ts'
import {
  checkSharedRequirement,
  visibleStockPositions,
} from '../src/modules/purchasing/utils/lowStock.ts'
import { utcLabel } from '../src/modules/purchasing/utils/workspace.ts'

const draft = (id: string, createdOn: string): PurchaseOrder =>
  ({
    id,
    reference: `PO-${id}`,
    status: 'Draft',
    supplierId: 's1',
    warehouse: 'Main',
    notes: 'Handle with care',
    createdOn,
    lines: [],
  }) as unknown as PurchaseOrder

const data = (...orders: PurchaseOrder[]) =>
  ({ orders, suppliers: [{ id: 's1', name: 'Fresh Foods' }] }) as unknown as PurchasingData

const quotation = (id: string, supplierExternalId: string, createdAtUtc: string) =>
  ({
    id,
    supplierExternalId,
    supplierNameSnapshot: `Supplier ${supplierExternalId}`,
    createdAtUtc,
    lines: [],
  }) as unknown as PurchasingQuotation

test('month choices list every active month once, newest first', () => {
  const months = activityMonths(data(draft('1', '2026-03-02'), draft('2', '2026-05-01')), [
    quotation('q1', 's1', '2026-05-09T00:00:00Z'),
    quotation('q2', 's1', '2025-12-31T00:00:00Z'),
  ])
  assert.deepEqual(months, ['2026-05', '2026-03', '2025-12'])
})

test('quotations are grouped by supplier in the order they arrive', () => {
  const at = '2026-05-09T00:00:00Z'
  const groups = groupQuotationsBySupplier([
    quotation('q1', 's2', at),
    quotation('q2', 's1', at),
    quotation('q3', 's2', at),
  ])
  assert.deepEqual(
    groups.map((group) => [group.id, group.name, group.quotations.map((item) => item.id)]),
    [
      ['s2', 'Supplier s2', ['q1', 'q3']],
      ['s1', 'Supplier s1', ['q2']],
    ],
  )
})

test('the activity chart counts records for each of the latest 12 active months', () => {
  assert.deepEqual(activityByMonth(['2026-05-09', '2026-04-01', '2026-05-01T08:00:00Z']), [
    ['2026-04', 1],
    ['2026-05', 2],
  ])
  const longHistory = Array.from({ length: 14 }, (_, index) =>
    index < 12 ? `2025-${String(index + 1).padStart(2, '0')}-01` : `2026-0${index - 11}-01`,
  )
  const months = activityByMonth(longHistory)
  assert.equal(months.length, 12)
  assert.equal(months[0][0], '2025-03')
})

test('the quotation history export has one row for each saved line', () => {
  const revision = {
    revision: 2,
    supplierNameSnapshot: 'Fresh Foods',
    lines: [
      { productNameSnapshot: 'Rice', quotedQuantity: '10.000', unitPrice: '120.5000' },
      { productNameSnapshot: 'Oil', quotedQuantity: '2.000', unitPrice: '90.0000' },
    ],
  } as unknown as PurchasingQuotationHistory
  const [title, header, ...rows] = quotationHistoryCsvRows('QT-1', [revision])
  assert.deepEqual(title, ['Quotation history snapshots'])
  assert.equal(rows.length, 2)
  assert.ok(rows.every((row) => row.length === header.length))
  const lineNumber = header.indexOf('Line number')
  assert.deepEqual(
    rows.map((row) => [row[0], row[1], row[lineNumber], row[lineNumber + 1]]),
    [
      ['QT-1', 2, 1, 'Rice'],
      ['QT-1', 2, 2, 'Oil'],
    ],
  )
})

const issued = (id: string, issuedAt: string): PortalOrder =>
  ({
    id,
    reference: `PO-${id}`,
    supplier: 'Fresh Foods',
    warehouse: 'Main',
    issuedAt,
    response: 'Accepted',
    shipment: null,
    lines: [{ sku: 'RICE-5', product: 'Rice', quantity: 5, received: 0 }],
    receipts: [],
  }) as unknown as PortalOrder

test('the dashboard shows an issued order once, newest first', () => {
  const rows = getDashboardRows(data(draft('1', '2026-05-01'), draft('2', '2026-05-03')), [
    issued('1', '2026-05-02T00:00:00Z'),
  ])
  assert.deepEqual(
    rows.map((row) => [row.id, row.issued]),
    [
      ['2', false],
      ['1', true],
    ],
  )
  assert.equal(rows[1].supplierId, 's1')
})

test('dashboard filters check supplier, month, status and the product code', () => {
  const rows = getDashboardRows(data(draft('2', '2026-04-03')), [
    issued('1', '2026-05-02T00:00:00Z'),
  ])
  const none = { month: '', search: '', supplierId: '', status: '' }
  const names = new Map([['s1', 'Fresh Foods']])
  const ids = (filters: Partial<typeof none>) =>
    filterDashboardRows(rows, { ...none, ...filters }, names).map((row) => row.id)
  assert.deepEqual(ids({}), ['1', '2'])
  assert.deepEqual(ids({ month: '2026-04' }), ['2'])
  assert.deepEqual(ids({ status: 'Draft' }), ['2'])
  assert.deepEqual(ids({ search: 'rice-5' }), ['1'])
  assert.deepEqual(ids({ search: 'fresh' }), ['1', '2'])
  assert.deepEqual(ids({ supplierId: 'other' }), [])
})

const position = (id: string, status: string, physicalQuantity: number, updatedAtUtc: string) =>
  ({ id, status, physicalQuantity, updatedAtUtc }) as PurchasingStockPosition

test('the shortage filter keeps low and empty stock, and sorting follows the choice', () => {
  const positions = [
    position('low', 'Low Stock', 4, '2026-05-01T00:00:00Z'),
    position('full', 'In Stock', 90, '2026-05-03T00:00:00Z'),
    position('empty', 'Out of Stock', 0, '2026-05-02T00:00:00Z'),
  ]
  const ids = (status: string, sort: string) =>
    visibleStockPositions(positions, status, sort).map((item) => item.id)
  assert.deepEqual(ids('Shortages', ''), ['low', 'empty'])
  assert.deepEqual(ids('In Stock', ''), ['full'])
  assert.deepEqual(ids('', 'Updated'), ['full', 'empty', 'low'])
  assert.deepEqual(ids('', 'Quantity'), ['empty', 'low', 'full'])
  assert.equal(positions[0].id, 'low')
})

test('a shared requirement needs a product, a supplier and a whole quantity above zero', () => {
  assert.deepEqual(checkSharedRequirement('sku-1', 's1', '12'), {
    productSkuId: 'sku-1',
    supplierId: 's1',
    requiredQuantity: 12,
  })
  for (const quantity of ['', '0', '-1', '1.5', 'many'])
    assert.equal(checkSharedRequirement('sku-1', 's1', quantity), null)
  assert.equal(checkSharedRequirement(undefined, 's1', '12'), null)
  assert.equal(checkSharedRequirement('sku-1', '', '12'), null)
})

test('saved times are shown in UTC and a broken value is not shown as a date', () => {
  assert.equal(utcLabel('2026-05-04T06:00:00Z'), '4 May 2026, 06:00 UTC')
  assert.equal(utcLabel('soon'), 'Invalid timestamp')
})

test('dashboard totals stay unknown until the orders are loaded', () => {
  assert.equal(countLabel(getWorkspaceCounts(undefined).pendingProposals), '—')
  const counts = getWorkspaceCounts({
    profile: {},
    events: [],
    proposals: [{ status: 'Pending review' }, { status: 'Accepted' }],
    orders: [
      { ...issued('1', '2026-05-02T00:00:00Z'), response: 'Awaiting reply' },
      { ...issued('2', '2026-05-02T00:00:00Z'), shipment: 'Dispatched' },
      { ...issued('3', '2026-05-02T00:00:00Z'), receipts: [{}] },
      { ...issued('4', '2026-05-02T00:00:00Z'), shipment: 'Delivered', received: true },
    ],
  } as unknown as Workspace)
  assert.deepEqual(counts, {
    openOrders: 3,
    pendingProposals: 1,
    partlyReceived: 1,
    supplierReplies: 3,
    pendingReceipts: 1,
  })
  assert.equal(countLabel(counts.openOrders), '03')
})
