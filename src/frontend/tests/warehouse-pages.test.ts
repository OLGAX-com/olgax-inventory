import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildWarehouseAlerts,
  buildWarehousePriorities,
  countTodayMovementLogRows,
} from '../src/modules/warehouse/components/home/warehouseAlerts.ts'
import {
  filterShelves,
  noShelfFilters,
  zoneShelfTotals,
} from '../src/modules/warehouse/components/locations/shelfFilter.ts'
import {
  allCategories,
  buildReportTable,
  productsInCategory,
} from '../src/modules/warehouse/components/reports/reportTable.ts'
import {
  splitZones,
  summarizeSopAudit,
} from '../src/modules/warehouse/components/sop/sopSummary.ts'
import { initialProducts } from '../src/modules/warehouse/data/demo/products.ts'
import { initialExceptions } from '../src/modules/warehouse/data/demo/stockChecks.ts'
import { initialZones } from '../src/modules/warehouse/data/demo/zones.ts'
import type {
  ManagerSopDeduction,
  WarehouseShelfRow,
} from '../src/modules/warehouse/types/warehouseTypes.ts'

test('the home page lists open work and leaves resolved cases out', () => {
  const [exception] = initialExceptions
  const alerts = buildWarehouseAlerts({
    requests: [],
    adjustments: [],
    exceptions: [
      { ...exception, status: 'Open' },
      { ...exception, status: 'Resolved' },
    ],
    replenishments: [],
    openOrderCount: 2,
  })
  assert.deepEqual(
    alerts.map((alert) => alert.title),
    [
      'Inbound POs Tracked (2)',
      '1 Open Exceptions',
      'No pending counts',
      'All Branch Requests Reviewed',
    ],
  )
})

const shelf = {
  id: 'A-R01-S01',
  product: 'Apples',
  sku: 'SKU-APL',
  zoneCode: '',
  zoneName: 'Zone A · Fruits & Vegetables',
  rack: 'R01',
  status: 'Occupied',
  staff: 'Kapila',
} as WarehouseShelfRow

test('shelves can be filtered by zone code even when only the zone name is stored', () => {
  assert.equal(filterShelves([shelf], { ...noShelfFilters, zone: 'ZONE-A' }).length, 1)
  assert.equal(filterShelves([shelf], { ...noShelfFilters, zone: 'ZONE-B' }).length, 0)
  assert.equal(filterShelves([shelf], { ...noShelfFilters, status: 'Available' }).length, 0)
})

test('zone totals prefer the API numbers and otherwise count the shelves', () => {
  const [zone] = initialZones
  assert.deepEqual(zoneShelfTotals(zone, [shelf]), { total: 1, occupied: 1, available: 0 })
  assert.equal(zoneShelfTotals({ ...zone, totalShelves: 12 }, [shelf]).total, 12)
})

test('SOP totals add text marks as numbers and count open findings', () => {
  const finding = (status: ManagerSopDeduction['status']) => ({ status }) as ManagerSopDeduction
  const summary = summarizeSopAudit(
    [
      { score: '20.5', maxScore: '25', deductions: 5, restored: 1 },
      { score: 24, maxScore: 25, deductions: 1, restored: 0 },
    ] as unknown as Parameters<typeof summarizeSopAudit>[0],
    [finding('Pending Action'), finding('Warning'), finding('Verified & Restored')],
  )
  assert.equal(summary.score, 44.5)
  assert.equal(summary.maxScore, 50)
  assert.equal(summary.openFindings.length, 2)
  assert.equal(summary.criticalCount, 1)
  assert.equal(summary.restoredFindings.length, 1)
})

test('zones stored as one text become a list', () => {
  assert.deepEqual(splitZones('Zone A / Zone B\nZone C'), ['Zone A', 'Zone B', 'Zone C'])
})

test('the alert report contains only products at or below the reorder level', () => {
  const low = { ...initialProducts[0], sku: 'LOW', stock: 5, reorder: 5 }
  const enough = { ...initialProducts[0], sku: 'ENOUGH', stock: 6, reorder: 5 }
  const table = buildReportTable({
    type: 'Alerts',
    isRealMode: true,
    movement: [],
    exceptions: [],
    products: [low, enough],
    allCategories: true,
  })
  assert.deepEqual(
    table.rows.map((row) => row[0]),
    ['LOW'],
  )
})

test('a report category also matches the category of the storage zone', () => {
  const [zone] = initialZones
  const product = { ...initialProducts[0], category: 'Other', zone: zone.name }
  assert.equal(productsInCategory([product], [zone], zone.category).length, 1)
  assert.equal(productsInCategory([product], [zone], 'Unknown').length, 0)
  assert.equal(productsInCategory([product], [zone], allCategories).length, 1)
})

test('warehouse home priorities map directly to low stock, incoming branch requests, inbound POs, and exception register', () => {
  const priorities = buildWarehousePriorities({
    lowStockCount: 4,
    pendingBranchRequestsCount: 2,
    inboundPoCount: 3,
    pendingInboundPoCount: 1,
    goodsReceiptsCount: 5,
    exceptionRegisterCount: 6,
  })
  assert.deepEqual(
    priorities.map((p) => ({
      key: p.key,
      page: p.page,
      section: p.section,
      statusFilter: p.statusFilter ?? null,
      count: p.count,
    })),
    [
      { key: 'low-stock', page: 'inventory', section: 'inventory-table', statusFilter: 'Low Stock', count: 4 },
      { key: 'branch-requests', page: 'requests', section: 'requests-incoming', statusFilter: null, count: 2 },
      { key: 'inbound-orders', page: 'requests', section: 'requests-inbound', statusFilter: null, count: 3 },
      { key: 'exceptions', page: 'exceptions', section: 'exceptions-register', statusFilter: null, count: 6 },
    ],
  )
})

test('today movement log counter counts only Sri Lanka today rows matching Stock Movement History', () => {
  const refDate = new Date('2026-12-26T09:00:00Z') // 2026-12-26 14:30 IST
  const logs = [
    { type: 'Receipt', createdAt: '2026-12-26T02:00:00Z' }, // 07:30 IST Dec 26
    { type: 'Stock', createdAt: '2026-12-25T20:00:00Z' }, // 01:30 IST Dec 26
    { type: 'Dispatch', createdAt: '2026-12-25T18:00:00Z' }, // 23:30 IST Dec 25 (yesterday in SL)
  ]
  assert.equal(countTodayMovementLogRows(logs, true, refDate), 2)
  assert.equal(countTodayMovementLogRows(logs, false, refDate), 1)
})
