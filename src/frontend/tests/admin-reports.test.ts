import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import type { DemoSession, RealSession } from '../src/services/auth.ts'
import { createAdminLocationService } from '../src/modules/admin/services/adminLocationService.ts'
import { createAdminReportService } from '../src/modules/admin/services/adminReportService.ts'
import { reportData, reportDemoDate } from '../src/modules/admin/data/mocks/reportData.ts'
import { locationData } from '../src/modules/admin/data/mocks/locationData.ts'
import { adminReportAssets } from '../src/modules/admin/assets/reportAssets.ts'
import {
  buildAdminReport,
  emptyReportFilters,
  eligibleReportLocations,
  resolveReportRange,
  shiftReportDate,
  validReportDate,
  validateReportFilters,
  validateReportRange,
} from '../src/modules/admin/utils/reports.ts'
import { adminPageHash, parseAdminPage } from '../src/modules/admin/utils/access.ts'
import { emptyLocationInput, locationInput } from '../src/modules/admin/utils/locations.ts'
import type { ReportFilters, ReportFormat } from '../src/modules/admin/types/reportTypes.ts'
import { FieldValidationError } from '../src/modules/admin/utils/fieldErrors.ts'

const session: DemoSession = {
  mode: 'demo',
  user: { id: 'demo-report-admin', username: 'fictional-test', roles: ['Admin'] },
}
const service = () => createAdminReportService(session, createAdminLocationService(session))
const filters = (): ReportFilters => ({ ...emptyReportFilters })
test('A10 default report reconciles all Figma KPIs, chart pairs and low-stock location counts from numeric records', async () => {
  const report = await service().getReport(filters())
  assert.deepEqual(report.kpis, { products: 1284, lowStock: 38, pendingOrders: 12 })
  assert.deepEqual(
    report.trend.map((row) => [row.stockIn, row.stockOut]),
    [
      [58, 42],
      [72, 56],
      [65, 48],
      [86, 71],
    ],
  )
  assert.deepEqual(
    report.lowStock.map((row) => row.items),
    [15, 11, 8, 4],
  )
  assert.equal(report.records.length, 120)
  assert.equal(report.snapshotDate, reportDemoDate)
  assert.equal(
    report.kpis.lowStock,
    report.lowStock.reduce((sum, row) => sum + row.items, 0),
  )
})
test('period presets resolve inclusive UTC ranges; movement totals reconcile and snapshots do not falsely scale by period length', async () => {
  const adapter = service()
  for (const period of ['7', '30', '90'] as const) {
    const input = { ...filters(), period },
      report = await adapter.getReport(input)
    assert.deepEqual(report.range, {
      start: shiftReportDate(reportDemoDate, 1 - Number(period)),
      end: reportDemoDate,
    })
    assert.equal(report.records.length, Number(period) * 4)
    assert.equal(
      report.trend.reduce((sum, row) => sum + row.stockIn, 0),
      report.records.reduce((sum, row) => sum + row.stockIn, 0),
    )
    assert.deepEqual(report.kpis, { products: 1284, lowStock: 38, pendingOrders: 12 })
  }
  const old = await adapter.getReport({
    ...filters(),
    period: 'custom',
    start: '2026-08-01',
    end: '2026-08-10',
  })
  assert.ok(old.kpis.products < 1284)
  assert.equal(old.snapshotDate, '2026-08-10')
})
test('custom range validation covers required dates, leap days, impossible dates, reversed dates and preview limits', () => {
  assert.equal(validReportDate('2026-02-29'), false)
  assert.equal(validReportDate('2024-02-29'), true)
  assert.equal(validReportDate('2026-13-01'), false)
  assert.equal(validReportDate('2026-1-01'), false)
  assert.deepEqual(Object.keys(validateReportRange('', '')).sort(), ['end', 'start'])
  assert.ok(validateReportRange('2026-10-28', '2026-10-27').end)
  assert.ok(validateReportRange('2024-01-01', '2026-10-27').end)
  assert.deepEqual(validateReportRange('2026-10-27', '2026-10-27'), {})
  assert.deepEqual(
    resolveReportRange(
      { ...filters(), period: 'custom', start: '2026-10-01', end: '2026-10-10' },
      reportDemoDate,
    ),
    { start: '2026-10-01', end: '2026-10-10' },
  )
})
test('individual and combined location reports use active A06 identities and do not double-count overlapping product sets', async () => {
  const adapter = service(),
    options = await adapter.getLocations()
  assert.equal(options.length, 4)
  assert.ok(
    options.every((location) => location.type !== 'Storage' && location.status === 'Active'),
  )
  const reports = await Promise.all(
    options.map((location) => adapter.getReport({ ...filters(), locationId: location.id })),
  )
  assert.deepEqual(
    reports.map((report) => report.kpis.lowStock),
    [4, 11, 8, 15],
  )
  assert.ok(
    reports.reduce((sum, report) => sum + report.kpis.products, 0) >
      (await adapter.getReport(filters())).kpis.products,
  )
  assert.equal(
    reports.reduce(
      (sum, report) => sum + report.trend.reduce((total, row) => total + row.stockOut, 0),
      0,
    ),
    217,
  )
})
test('A06 name changes and new active locations appear without modifying location data or inventing stock for new locations', async () => {
  const locations = createAdminLocationService(session),
    adapter = createAdminReportService(session, locations)
  await locations.updateLocation('demo-branch-01', {
    ...locationInput(locationData[1]),
    name: 'Fictional renamed branch',
  })
  assert.ok(
    (await adapter.getReport(filters())).lowStock.some(
      (row) => row.name === 'Fictional renamed branch',
    ),
  )
  const added = await locations.createLocation({
    ...emptyLocationInput,
    name: 'Fictional new branch',
    type: 'Branch',
    status: 'Active',
  })
  assert.equal((await adapter.getLocations()).length, 5)
  const empty = await adapter.getReport({ ...filters(), locationId: added.id })
  assert.equal(empty.hasData, false)
  assert.equal(empty.records.length, 0)
  assert.deepEqual(empty.kpis, { products: 0, lowStock: 0, pendingOrders: 0 })
  assert.equal((await createAdminLocationService(session).getLocations()).length, 6)
})
test('unknown, planned and storage locations and unsupported periods are rejected without fallback', async () => {
  for (const locationId of ['missing', 'demo-overflow', 'demo-storage']) {
    assert.ok(validateReportFilters({ ...filters(), locationId }, locationData).locationId)
    await assert.rejects(service().getReport({ ...filters(), locationId }), FieldValidationError)
  }
  assert.ok(
    validateReportFilters({ ...filters(), period: '365' as ReportFilters['period'] }, locationData)
      .period,
  )
  assert.equal(eligibleReportLocations(locationData).length, 4)
})
test('empty datasets and out-of-coverage periods return explicit empty reports without copying latest or unrelated samples', () => {
  const empty = buildAdminReport(
    reportData,
    { ...filters(), period: 'custom', start: '2030-01-01', end: '2030-01-02' },
    locationData,
    reportDemoDate,
  )
  assert.equal(empty.hasData, false)
  assert.equal(empty.snapshotDate, null)
  assert.equal(empty.records.length, 0)
  assert.equal(buildAdminReport([], filters(), locationData, reportDemoDate).hasData, false)
  assert.equal(buildAdminReport(reportData, filters(), [], reportDemoDate).locations.length, 0)
})
test('PDF/CSV previews contain the selected filters and numeric results and never claim generated or queued files', async () => {
  for (const format of ['PDF', 'CSV'] as const) {
    const input = { ...filters(), locationId: 'demo-branch-02', period: '7' as const },
      preview = await service().previewReport(input, format)
    assert.equal(preview.generated, false)
    assert.equal(preview.format, format)
    assert.deepEqual(preview.report.filters, input)
    assert.equal(preview.report.kpis.lowStock, 8)
    assert.match(preview.message, /No file was generated or queued/)
  }
  await assert.rejects(
    service().previewReport(filters(), 'EXCEL' as ReportFormat),
    /Choose PDF or CSV/,
  )
})
test('demo queries isolate inputs, outputs, fixtures and fresh sessions and never fetch', async () => {
  const before = structuredClone({ reportData, locationData }),
    original = globalThis.fetch
  let requests = 0
  globalThis.fetch = (() => {
    requests++
    throw new Error('Unexpected network')
  }) as typeof fetch
  try {
    const adapter = service(),
      input = filters(),
      pending = adapter.getReport(input)
    input.locationId = 'missing'
    const report = await pending
    report.records[0].stockIn = 999
    report.locations[0].name = 'tampered'
    assert.deepEqual(await adapter.getReport(filters()), await service().getReport(filters()))
    assert.deepEqual({ reportData, locationData }, before)
    assert.equal(requests, 0)
  } finally {
    globalThis.fetch = original
  }
})
test('Real mode, mismatched adapters and non-Admin roles reject every operation without network or demo data', async () => {
  const real: RealSession = { ...session, mode: 'real', accessToken: 'test-only-token' }
  const sessions = [
    real,
    ...[
      'PurchasingManager',
      'BranchManager',
      'BranchStaff',
      'WarehouseManager',
      'WarehouseStaff',
      'Supplier',
    ].map((role) => ({ ...session, user: { ...session.user, roles: [role] } })),
  ]
  for (const current of sessions) {
    const adapter = createAdminReportService(current, createAdminLocationService(current))
    for (const operation of [
      () => adapter.getLocations(),
      () => adapter.getReport(filters()),
      () => adapter.previewReport(filters(), 'PDF'),
    ])
      await assert.rejects(operation(), /Admin access|required|unavailable in REAL mode/)
  }
  await assert.rejects(
    createAdminReportService(session, createAdminLocationService(real)).getReport(filters()),
    /unavailable in REAL mode/,
  )
})
test('all Admin routes remain exact and Reports/Audit routes reject unsupported aliases', () => {
  for (const page of [
    'dashboard',
    'users',
    'roles',
    'products',
    'references',
    'settings',
    'branches',
    'reports',
    'audit-logs',
  ] as const)
    assert.equal(parseAdminPage(adminPageHash(page)), page)
  for (const hash of [
    '#/admin/reports/unknown',
    '#/admin/reports?scope=all',
    '#/admin/Reports',
    '#/admin/audit',
  ])
    assert.equal(parseAdminPage(hash), 'dashboard')
})
test('all six A10 SVG assets exist and preserve their exported geometry', async () => {
  for (const pair of Object.values(adminReportAssets))
    for (const asset of Object.values(pair)) {
      const url = new URL(`../public${asset.src}`, import.meta.url),
        svg = await readFile(url, 'utf8')
      assert.ok((await stat(url)).size > 100)
      assert.match(svg, new RegExp(`width="${asset.width}"`))
      assert.match(svg, new RegExp(`height="${asset.height}"`))
    }
})
