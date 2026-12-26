import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { WarehouseApiError, warehouseService as api } from '../src/services/api/warehouseService.ts'
import {
  buildAutoExpiryAlerts,
  computeDiscountedUnitPrice,
  formatWarehouseLocalDateTime,
  loadDemoProductHistoryEntries,
  QUICK_DEAL_DISCOUNTS,
  resolveInventoryProductSpecs,
  type NearExpiryRuleConfig,
} from '../src/modules/warehouse/data/expiryRulesAndSpecs.ts'
import { aggregateRequestBasedStockMovement } from '../src/modules/warehouse/data/stockMovementAggregator.ts'
import {
  buildDamagedProductsRegister,
  buildExpiredProductsRegister,
} from '../src/modules/warehouse/data/adjustmentRegisters.ts'
import {
  buildStructuredExceptionNote,
  EXCEPTION_ZONE_CATALOG,
  getDamageReasonsForZone,
  parseStructuredExceptionMeta,
} from '../src/modules/warehouse-staff/data/exceptionCatalog.ts'
import { parsePageAndSectionTarget } from '../src/modules/shared/navigation/sectionFocus.ts'
import {
  BRANCH_DESTINATION_OPTIONS,
  CHARITY_ORGANIZATIONS,
  DEFAULT_TABLE_ROWS,
  DISPOSAL_METHODS,
  DISPOSAL_REASONS,
  PAGINATION_ROW_OPTIONS,
  PURCHASING_MANAGER_NAME,
  QUICK_DEAL_REASONS,
  RETURN_REASONS,
  WAREHOUSE_ZONE_DIRECTORY,
} from '../src/modules/warehouse/data/warehouseConstants.ts'

test('Warehouse uses the current credential, preserves cancellation and encodes identifiers', async t => {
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
  await api.updateShelfLocation(token, 'loc-1', { status: 'Available', assignedStaff: '@op', version: 1 })
  await api.createStaffTask(token, { title: 'Cycle count', detail: 'Verify Zone A', tone: 'blue' })
  await api.createRelocationTask(token, { sku: 'SKU-1', destLocationCode: 'A-R01-S01', qty: 4, assignedStaff: '@op' })
  await api.createManagerInstruction(token, { title: 'Isolate batch', product: 'Milk', detail: 'Move to holding', tone: 'amber' })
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

test('Warehouse surfaces validation and conflicts, separates 401 and 403, and suppresses server details', async t => {
  let status = 400
  t.mock.method(globalThis, 'fetch', async () => Response.json(
    status === 400 ? { errors: { quantity: ['Invalid count'] } } : { message: 'Conflict detail' }, { status }))
  for (const [code, expected] of [
    [400, /Invalid count/], [401, /Session expired/], [403, /cannot perform/],
    [409, /Conflict detail/], [500, /Warehouse request failed/],
  ] as const) {
    status = code
    await assert.rejects(api.completeFulfillmentTask(randomUUID(), 'TASK'), error =>
      error instanceof WarehouseApiError && error.status === code && expected.test(error.message))
  }
})

test('Password changes use shared authentication and require a confirmed response', async t => {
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

test('Warehouse inventory product drawer resolves full specs, unit price, and total valuation', () => {
  const specs = resolveInventoryProductSpecs({
    sku: 'SKU-R25',
    name: 'Keeri Samba Rice 5kg',
    category: 'Grocery & Dry Products',
    stock: 20,
    unitPrice: 'LKR 1,450',
    barcode: '4790123456796',
    addedAt: '2026-12-25T03:45:00.000Z',
  })
  assert.equal(specs.brandName, 'Lanka Foods')
  assert.equal(specs.manufacturer, 'Araliya Rice Mills')
  assert.equal(specs.netWeight, '5kg')
  assert.match(specs.variant, /Keeri Samba/i)
  assert.equal(specs.countryOfRegistration, 'Sri Lanka')
  assert.equal(specs.pricePerUnitFormatted, 'LKR 1,450')
  assert.equal(specs.totalValuationFormatted, 'LKR 29,000')
  assert.match(specs.addedAtFormatted, /^2026-12-25/)
})

test('Warehouse exceptions auto-flag near-expiry and expired inventory using default and custom product rules', () => {
  const refDate = new Date(2026, 11, 24) // 2026-12-24
  const rules: NearExpiryRuleConfig = {
    defaultDays: 7,
    productDays: {
      'SKU-CUSTOM-30': 30,
      'SKU-CUSTOM-3': 3,
    },
    autoCaseOverrides: {},
  }
  const alerts = buildAutoExpiryAlerts(
    [
      { sku: 'SKU-EXPIRED', name: 'Old Bread', zone: 'Zone F', rack: 'Rack 01', bin: 'Bin F01', stock: 10, expiry: '2026-12-20' },
      { sku: 'SKU-DEF-5D', name: 'Fresh Milk 1L', zone: 'Zone D', rack: 'Rack 02', bin: 'Bin D01', stock: 25, expiry: '2026-12-29' },
      { sku: 'SKU-CUSTOM-3', name: 'Organic Spinach', zone: 'Zone A', rack: 'Rack 01', bin: 'Bin A01', stock: 15, expiry: '2026-12-29' },
      { sku: 'SKU-CUSTOM-30', name: 'Canned Beans', zone: 'Zone C', rack: 'Rack 03', bin: 'Bin C02', stock: 40, expiry: '2027-01-15' },
      { sku: 'SKU-SAFE', name: 'Sugar 1kg', zone: 'Zone C', rack: 'Rack 01', bin: 'Bin C01', stock: 50, expiry: '2027-08-01' },
    ],
    rules,
    refDate
  )

  assert.deepEqual(alerts.map((a) => [a.sku, a.type, a.alertStartDate, a.expiryDate]), [
    ['SKU-EXPIRED', 'Already Expired', '2026-12-13', '2026-12-20'],
    ['SKU-DEF-5D', 'Near Expiry', '2026-12-22', '2026-12-29'],
    ['SKU-CUSTOM-30', 'Near Expiry', '2026-12-16', '2027-01-15'],
  ])
})

test('Warehouse Home movement chart aggregates Issued from Branch Requests and Received from Inbound POs / GRNs / Regular Purchases', () => {
  const refDate = new Date(2026, 11, 24) // 2026-12-24
  const result = aggregateRequestBasedStockMovement({
    period: '7d',
    isRealMode: true,
    referenceDate: refDate,
    requests: [
      {
        id: 'BREQ-1',
        branchName: 'Moratuwa',
        branchCode: 'BR-01',
        requestedDate: 'Today · 09:15 AM',
        items: [{ sku: 'SKU-R25', name: 'Rice', qty: 40 }],
        totalUnits: 40,
        priority: 'Urgent',
        status: 'Pending',
        destinationBay: 'Bay 01',
      },
      {
        id: 'BREQ-2',
        branchName: 'Galle',
        branchCode: 'BR-03',
        requestedDate: 'Yesterday · 15:00 PM',
        items: [{ sku: 'SKU-OIL', name: 'Oil', qty: 25 }],
        totalUnits: 25,
        priority: 'Standard',
        status: 'Rejected',
        destinationBay: 'Bay 02',
      },
    ],
    goodsReceipts: [
      {
        ref: 'RCV-3001',
        linked: 'PO-9001',
        supplier: 'Lanka Foods',
        items: 'Rice 5kg',
        qty: '100 units',
        date: '23 Dec 2026',
        receivedBy: 'Staff',
        status: 'Received',
      },
    ],
    inboundPurchaseOrders: [
      {
        id: 'po-1',
        reference: 'PO-9001',
        status: 'Received',
        supplierName: 'Lanka Foods',
        warehouseName: 'Central Warehouse',
        expectedDeliveryDate: '2026-12-23',
        lines: [{ productCode: 'SKU-R25', productName: 'Rice 5kg', unit: 'units', orderedQty: 100, receivedQty: 100 }],
      },
      {
        id: 'po-2',
        reference: 'PO-9002',
        status: 'Partially Received',
        supplierName: 'Milco',
        warehouseName: 'Central Warehouse',
        expectedDeliveryDate: '2026-12-24',
        lines: [{ productCode: 'SKU-BTR', productName: 'Butter', unit: 'units', orderedQty: 60, receivedQty: 45 }],
      },
    ],
    regularPurchases: [
      {
        id: 'REG-101',
        itemSku: 'SKU-YGT',
        itemName: 'Kotmale Set Yoghurt',
        quantity: 80,
        unit: 'packs',
        frequencyDays: 2,
        lastDeliveryStatus: 'Arrived',
        lastDeliveryDate: '2026-12-22',
        purchasingOfficer: 'Sakith',
        purchasingStatus: 'Approved',
        notes: '',
        updatedBy: 'Manager',
      },
    ],
    replenishments: [],
  })

  assert.equal(result.totalIssued, 40)
  assert.equal(result.totalReceived, 225) // 100 (GRN, PO-9001 deduped) + 45 (PO-9002) + 80 (Arrived REG-101)
  const dec24 = result.bars.find((b) => b.day === '24 DEC')
  const dec23 = result.bars.find((b) => b.day === '23 DEC')
  const dec22 = result.bars.find((b) => b.day === '22 DEC')
  assert.equal(dec24?.issued, 40)
  assert.equal(dec24?.received, 45)
  assert.equal(dec23?.received, 100)
  assert.equal(dec22?.received, 80)

  const customMonthly = aggregateRequestBasedStockMovement({
    period: 'custom',
    customStartDate: '2026-07-01',
    customEndDate: '2026-12-24',
    isRealMode: true,
    referenceDate: refDate,
    requests: [],
    goodsReceipts: [],
    inboundPurchaseOrders: [],
    regularPurchases: [],
    replenishments: [],
  })
  assert.equal(customMonthly.bars.length, 6)
})

test('Warehouse exception Quick Deal calculates discounted branch prices across 0% to 100%', () => {
  assert.deepEqual([...QUICK_DEAL_DISCOUNTS], [0, 5, 10, 30, 70, 100])
  assert.equal(computeDiscountedUnitPrice(1000, 0), 1000)
  assert.equal(computeDiscountedUnitPrice(1000, 5), 950)
  assert.equal(computeDiscountedUnitPrice(1000, 10), 900)
  assert.equal(computeDiscountedUnitPrice(1000, 30), 700)
  assert.equal(computeDiscountedUnitPrice(1000, 70), 300)
  assert.equal(computeDiscountedUnitPrice(1000, 100), 0)
})

test('Warehouse reorder threshold endpoint, stock history endpoint, and fallback entry resolution work cleanly', async t => {
  const token = randomUUID()
  const calls: [string, string][] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    calls.push([init.method || 'GET', url])
    if (url.endsWith('/history')) {
      return Response.json([
        {
          id: randomUUID(),
          sku: 'SKU-R25',
          barcode: '4790123456796',
          productName: 'Keeri Samba Rice 5kg',
          entryType: 'Scan Restock',
          addedQty: 20,
          stockBefore: 40,
          stockAfter: 60,
          unitPriceLkr: 1500,
          unitPriceFormatted: 'LKR 1,500',
          totalPriceLkr: 30000,
          totalPriceFormatted: 'LKR 30,000',
          expiryDate: '2027-05-01',
          zoneCode: 'ZONE-C',
          locationSummary: 'ZONE-C · Bin C02',
          actor: 'staff.test',
          notes: 'Added +20',
          recordedAtUtc: '2026-12-25T04:00:00Z',
        },
      ])
    }
    return Response.json({ sku: 'SKU-R25', reorderLevel: 80, managerStatus: 'Low Stock', version: 2 })
  })

  const updated = await api.updateReorderLevel(token, 'SKU-R25', { reorderLevel: 80, version: 1 })
  assert.equal(updated.reorderLevel, 80)
  assert.equal(updated.managerStatus, 'Low Stock')

  const history = await api.getStockHistory(token, 'SKU-R25')
  assert.equal(history.length, 1)
  assert.equal(history[0].unitPriceLkr, 1500)
  assert.equal(history[0].totalPriceLkr, 30000)

  assert.deepEqual(calls, [
    ['PATCH', '/api/warehouse/inventory/SKU-R25/reorder-level'],
    ['GET', '/api/warehouse/inventory/SKU-R25/history'],
  ])

  const fallbackHistory = loadDemoProductHistoryEntries('SKU-R25', {
    barcode: '4790123456796',
    name: 'Keeri Samba Rice 5kg',
    stock: 20,
    unitPriceLkr: 1450,
    expiry: '2027-02-28',
    zone: 'Zone C · Grocery & Dry Products',
    bin: 'Bin C02',
  })
  assert.equal(fallbackHistory.length, 1)
  assert.equal(fallbackHistory[0].totalPriceFormatted, 'LKR 29,000')
})

test('Stock adjustments separate Damaged and Expired registers into supplier vs inside-warehouse categories', () => {
  const damaged = buildDamagedProductsRegister({
    exceptions: [
      {
        id: 'EXC-0909',
        sku: 'SKU-FLR',
        product: 'Prima Flour 1kg',
        zone: 'Zone C · Bin C08',
        type: 'Damaged in transit',
        severity: 'Low',
        source: 'Supplier arrival',
        batch: 'FL-402',
        supplier: 'Prima Ceylon',
        expiryDate: '2026-12-10',
        qty: 6,
        reportedDate: 'Yesterday',
        reportedBy: 'Roshan',
        status: 'Open',
        notes: 'Bags torn on delivery pallet',
        actionRequired: 'Claim logged',
      },
      {
        id: 'EXC-0912',
        sku: 'SKU-M01',
        product: 'Fresh Milk 1L',
        zone: 'Zone D · Bin D01',
        type: 'Packaging tear',
        severity: 'Medium',
        source: 'Stored stock',
        batch: 'M-2710',
        supplier: 'Lanka Dairy Co.',
        expiryDate: '2026-11-28',
        qty: 4,
        reportedDate: 'Today',
        reportedBy: 'Kapila',
        status: 'Approved',
        notes: 'Carton punctured during pallet offloading',
        actionRequired: 'Isolate',
      },
      {
        id: 'EXC-0913',
        sku: 'SKU-SGR',
        product: 'White Sugar 1kg',
        zone: 'Zone C · Bin C02',
        type: 'Damaged',
        severity: 'High',
        source: 'Within the Warehouse',
        batch: 'SG-101',
        supplier: 'Lanka Sugar',
        expiryDate: '2027-02-01',
        qty: 2,
        reportedDate: 'Today',
        reportedBy: 'Gayan',
        status: 'Resolved',
        notes: 'Sent to Quick Deal',
        actionRequired: 'Sent to Branches (QD-101)',
      },
      {
        id: 'EXC-0914',
        sku: 'SKU-OIL',
        product: 'Coconut Oil 1L',
        zone: 'Zone C · Bin C05',
        type: 'Damaged',
        severity: 'Medium',
        source: 'By Supplier',
        batch: 'OL-205',
        supplier: 'Ceylon Oils',
        expiryDate: '2027-03-10',
        qty: 3,
        reportedDate: 'Today',
        reportedBy: 'Gayan',
        status: 'Rejected',
        notes: 'Sealed intact upon inspection',
        actionRequired: 'Rejected by Sahiru',
      },
    ],
    adjustments: [],
    products: [],
  })

  assert.equal(damaged.length, 2)
  assert.equal(damaged[0].category, 'Damaged by Supplier')
  assert.equal(damaged[1].category, 'Damaged Inside Warehouse')

  const expired = buildExpiredProductsRegister({
    exceptions: [],
    adjustments: [
      {
        id: 'ADJ-WH-088',
        sku: 'SKU-YGT',
        product: 'Set Yoghurt',
        location: 'Zone D · Receiving',
        recordedQty: 20,
        countedQty: 14,
        variance: -6,
        reason: 'Expired by Supplier',
        date: '25 Dec 2026',
        reportedBy: 'sahiru',
        status: 'Pending Review',
      },
    ],
    products: [
      {
        sku: 'SKU-APP',
        name: 'Royal Gala Apples',
        category: 'Fruits & Vegetables',
        zone: 'Zone A · Fruits & Vegetables',
        rack: 'Cooler A2',
        bin: 'Bin A01',
        stock: 45,
        reorder: 25,
        batch: 'AP-102',
        expiry: '2026-11-26',
        unitPrice: 'LKR 3,200',
        status: 'In Stock',
      },
    ],
    referenceDate: new Date(2026, 11, 25),
  })

  assert.equal(expired.length, 2)
  assert.equal(expired[0].category, 'Expired by Supplier')
  assert.equal(expired[0].qty, 6)
  assert.equal(expired[1].category, 'Expired Inside Warehouse')
  assert.equal(expired[1].sku, 'SKU-APP')
})

test('formatWarehouseLocalDateTime converts UTC ISO and UTC strings to Sri Lanka local time without UTC label', () => {
  const fromIso = formatWarehouseLocalDateTime('2026-12-25T06:01:09.000Z')
  assert.equal(fromIso, '2026-12-25 · 11:31:09 AM')

  const fromLegacyUtc = formatWarehouseLocalDateTime('25 Dec 2026 06:01 UTC')
  assert.equal(fromLegacyUtc, '2026-12-25 · 11:31:00 AM')
  assert.equal(fromLegacyUtc.includes('UTC'), false)
})

test('Exception catalog exposes 10 zones with 5 specific damage reasons each and parses structured exception notes', () => {
  assert.equal(EXCEPTION_ZONE_CATALOG.length, 10)
  for (const zone of EXCEPTION_ZONE_CATALOG) {
    assert.equal(zone.damageReasons.length, 5)
  }
  assert.deepEqual(getDamageReasonsForZone('ZONE-A'), ['Rotten', 'Overripe', 'Physical Damage', 'Pest Damage', 'Fungal Growth'])
  assert.deepEqual(getDamageReasonsForZone('ZONE-G'), ['Bottle Damage', 'Can Damage', 'Leakage', 'Seal Damage', 'Packaging Damage'])

  const note = buildStructuredExceptionNote({
    reason: 'Bottle Damage',
    unit: 'bottles',
    department: 'Dry department',
    zoneLabel: 'Zone G · Beverages',
    userNote: '2 crates cracked during unload',
  })
  const parsed = parseStructuredExceptionMeta(note)
  assert.equal(parsed.reason, 'Bottle Damage')
  assert.equal(parsed.unit, 'bottles')
  assert.equal(parsed.department, 'Dry department')
  assert.equal(parsed.cleanNotes, '2 crates cracked during unload')

  const damaged = buildDamagedProductsRegister({
    exceptions: [
      {
        id: 'EXC-9001',
        sku: 'SKU-BEV',
        product: 'Coca Cola 1.5L',
        zone: 'Zone G · Beverages',
        type: 'Damaged',
        severity: 'High',
        qty: 6,
        reportedDate: '2026-12-25 · 01:30:00 PM',
        reportedBy: 'kapila123',
        reportedByName: 'Kapila Gamage',
        status: 'Open',
        source: 'By Supplier',
        notes: note,
        actionRequired: 'Pending Manager review',
      },
    ],
    adjustments: [],
    products: [],
  })
  assert.equal(damaged.length, 1)
  assert.equal(damaged[0].category, 'Damaged by Supplier')
  assert.equal(damaged[0].unit, 'bottles')
  assert.equal(damaged[0].reportedBy, 'Kapila Gamage')
  assert.equal(damaged[0].details, 'Bottle Damage — 2 crates cracked during unload')
})

test('Notification target parser resolves page and exact table section anchors cleanly', () => {
  const pages = ['home', 'adjustments', 'exceptions', 'requests', 'history'] as const
  assert.deepEqual(
    parsePageAndSectionTarget('adjustments:damaged', pages, 'home'),
    { page: 'adjustments', section: 'damaged' }
  )
  assert.deepEqual(
    parsePageAndSectionTarget('exceptions:quick-deals', pages, 'home'),
    { page: 'exceptions', section: 'quick-deals' }
  )
  assert.deepEqual(
    parsePageAndSectionTarget('requests', pages, 'home'),
    { page: 'requests', section: undefined }
  )
  assert.deepEqual(
    parsePageAndSectionTarget('unknown:ignored', pages, 'home'),
    { page: 'home', section: 'ignored' }
  )
})

test('Central warehouse configuration constants expose canonical options and 10 zones without duplicates', () => {
  assert.deepEqual([...PAGINATION_ROW_OPTIONS], [4, 8, 12, 20])
  assert.equal(DEFAULT_TABLE_ROWS, 4)
  assert.ok(PURCHASING_MANAGER_NAME.length > 0)
  assert.ok(BRANCH_DESTINATION_OPTIONS.includes('All Branches'))
  assert.ok(QUICK_DEAL_REASONS.includes('Other'))
  assert.ok(RETURN_REASONS.includes('Other'))
  assert.ok(CHARITY_ORGANIZATIONS.includes('Other'))
  assert.ok(DISPOSAL_METHODS.includes('Other'))
  assert.ok(DISPOSAL_REASONS.includes('Other'))
  assert.equal(Object.keys(WAREHOUSE_ZONE_DIRECTORY).length, 10)
})
