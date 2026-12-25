import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import type { DemoSession, RealSession } from '../src/services/auth.ts'
import type { AuditEvent, AuditFilters } from '../src/modules/admin/types/auditTypes.ts'
import { auditData } from '../src/modules/admin/data/mocks/auditData.ts'
import { createAdminAuditService } from '../src/modules/admin/services/adminAuditService.ts'
import {
  auditPage,
  auditTimestamp,
  emptyAuditFilters,
  filterAuditEvents,
  filteredAuditSelection,
} from '../src/modules/admin/utils/audit.ts'
import { adminAuditAssets } from '../src/modules/admin/assets/auditAssets.ts'
import { adminPageHash, parseAdminPage } from '../src/modules/admin/utils/access.ts'
import { createAdminSettingsService } from '../src/modules/admin/services/adminSettingsService.ts'
import { createAdminLocationService } from '../src/modules/admin/services/adminLocationService.ts'
import { createAdminReportService } from '../src/modules/admin/services/adminReportService.ts'
import { emptyReportFilters } from '../src/modules/admin/utils/reports.ts'

const session: DemoSession = {
  mode: 'demo',
  user: { id: 'audit-test-admin', username: 'fictional-test', roles: ['Admin'] },
}
const filtered = (changes: Partial<AuditFilters> = {}) =>
  filterAuditEvents(auditData.events, { ...emptyAuditFilters, ...changes }, auditData.asOf)
test('A09 default dataset matches the five illustrated events and selected variant comparison without rebasing timestamps', () => {
  assert.deepEqual(
    filtered().map((event) => event.id),
    ['LOG-001', 'LOG-002', 'LOG-003', 'LOG-004', 'LOG-005'],
  )
  assert.equal(auditData.events.length, 12)
  const page = auditPage(filtered(), 1, 'LOG-002')
  assert.equal(page.selected?.recordId, 'PV-DEMO-008')
  assert.equal(page.pages, 1)
  assert.deepEqual(page.selected?.comparison, {
    field: 'Variant label',
    before: '250g',
    after: '250 g',
  })
  assert.match(auditTimestamp(page.selected!.timestamp), /22 Oct 2026 · 09:20 AM/)
})
test('search matches actor, role, record ID, action, entity and summary with case/whitespace normalization', () => {
  for (const search of [
    ' demo   administrator ',
    'pv-demo-008',
    'product_variant_updated',
    'ProductVariant',
    'metadata updated',
  ]) {
    assert.ok(
      filtered({ search }).some((event) => event.id === 'LOG-002'),
      search,
    )
  }
  assert.equal(filtered({ search: 'unmatched-query' }).length, 0)
  assert.deepEqual(
    filtered({ search: 'warehouse staff' }).map((event) => event.id),
    ['LOG-003'],
  )
})
test('event types and time periods combine with search against the actual dataset', () => {
  assert.deepEqual(
    filtered({ type: 'catalog' }).map((event) => event.id),
    ['LOG-002'],
  )
  assert.equal(filtered({ period: '24h' }).length, 2)
  assert.equal(filtered({ period: '30' }).length, 10)
  assert.equal(filtered({ period: '90' }).length, 12)
  assert.deepEqual(
    filtered({ period: 'all', type: 'accounts', search: 'reviewer' }).map((event) => event.id),
    ['LOG-008', 'LOG-011'],
  )
  assert.equal(filtered({ type: 'purchasing', search: 'ProductVariant' }).length, 0)
})
test('time filters use parsed instants with strict lower/inclusive upper boundaries and exclude invalid/future timestamps', () => {
  const end = Date.parse(auditData.asOf),
    lower = end - 7 * 86400000
  const row = auditData.events[0],
    withDate = (id: string, time: number): AuditEvent => ({
      ...row,
      id,
      timestamp: new Date(time).toISOString(),
    })
  const events = [
    withDate('at-lower', lower),
    withDate('inside', lower + 1),
    withDate('at-end', end),
    withDate('future', end + 1),
    { ...row, id: 'invalid', timestamp: 'not-a-date' },
  ]
  assert.deepEqual(
    filterAuditEvents(events, emptyAuditFilters, auditData.asOf).map((event) => event.id),
    ['at-end', 'inside'],
  )
  assert.ok(
    !filterAuditEvents(events, { ...emptyAuditFilters, period: 'all' }, auditData.asOf).some(
      (event) => event.id === 'future' || event.id === 'invalid',
    ),
  )
  const before = structuredClone(auditData)
  assert.deepEqual(
    filterAuditEvents(auditData.events, emptyAuditFilters, '2030-01-01T00:00:00Z'),
    [],
  )
  assert.deepEqual(auditData, before)
})
test('unsupported filters and invalid dataset clocks fail explicitly', () => {
  assert.throws(() => filtered({ period: '365' as AuditFilters['period'] }), /supported audit/)
  assert.throws(() => filtered({ type: 'unknown' as AuditFilters['type'] }), /supported audit/)
  assert.throws(
    () => filterAuditEvents(auditData.events, emptyAuditFilters, 'invalid'),
    /clock is unavailable/,
  )
})
test('pagination clamps empty/invalid/out-of-range pages and keeps details aligned with visible selected records', () => {
  const all = filtered({ period: 'all' })
  assert.deepEqual(
    auditPage(all, 2, null).rows.map((event) => event.id),
    ['LOG-006', 'LOG-007', 'LOG-008', 'LOG-009', 'LOG-010'],
  )
  assert.equal(auditPage(all, 2, 'LOG-008').selected?.id, 'LOG-008')
  assert.equal(auditPage(all, 2, 'LOG-002').selected?.id, 'LOG-006')
  assert.equal(auditPage(all, 99, null).page, 3)
  assert.equal(auditPage(all, -9, null).page, 1)
  assert.equal(auditPage(all, NaN, null).page, 1)
  assert.deepEqual(auditPage([], 4, 'LOG-002'), {
    page: 1,
    pages: 1,
    rows: [],
    total: 0,
    selected: null,
    from: 0,
    to: 0,
  })
})
test('filter changes retain a matching selection and its page, otherwise reset to the first result or empty', () => {
  assert.deepEqual(filteredAuditSelection(filtered({ period: 'all' }), 'LOG-011'), {
    page: 3,
    selectedId: 'LOG-011',
  })
  assert.deepEqual(filteredAuditSelection(filtered(), 'LOG-011'), {
    page: 1,
    selectedId: 'LOG-001',
  })
  assert.deepEqual(filteredAuditSelection(filtered({ type: 'catalog' }), 'LOG-002'), {
    page: 1,
    selectedId: 'LOG-002',
  })
  assert.deepEqual(filteredAuditSelection([], 'LOG-002'), { page: 1, selectedId: null })
})
test('records without supplied Before/After data do not acquire invented comparisons', () => {
  assert.equal(auditData.events.filter((event) => event.comparison !== null).length, 1)
  for (const id of ['LOG-001', 'LOG-003', 'LOG-004', 'LOG-005'])
    assert.equal(auditData.events.find((event) => event.id === id)?.comparison, null)
})
test('audit service exposes only reads, makes no API/storage calls and returns isolated fictional snapshots', async () => {
  const original = globalThis.fetch,
    before = structuredClone(auditData)
  let requests = 0
  globalThis.fetch = (() => {
    requests++
    throw new Error('Unexpected fetch')
  }) as typeof fetch
  try {
    const service = createAdminAuditService(session)
    assert.deepEqual(Object.keys(service).sort(), ['getEvents', 'mode'])
    const result = await service.getEvents()
    result.events[0].actor = 'tampered'
    result.events.push({ ...result.events[0], id: 'injected' })
    assert.deepEqual(await service.getEvents(), before)
    assert.deepEqual(await createAdminAuditService(session).getEvents(), before)
    assert.deepEqual(auditData, before)
    assert.equal(requests, 0)
  } finally {
    globalThis.fetch = original
  }
})
test('every non-Admin role is rejected without fixture fallback or network', async () => {
  const real: RealSession = { ...session, mode: 'real', accessToken: 'test-only-token' }
  const signal = new AbortController().signal
  const query = { filters: emptyAuditFilters, page: 1, selectedId: null }
  for (const role of [
    'PurchasingManager',
    'BranchManager',
    'BranchStaff',
    'WarehouseManager',
    'WarehouseStaff',
    'Supplier',
  ]) {
    await assert.rejects(
      createAdminAuditService({ ...session, user: { ...session.user, roles: [role] } }).getEvents(),
      /Admin access is required/,
    )
    await assert.rejects(
      createAdminAuditService({ ...real, user: { ...real.user, roles: [role] } }).list(
        query,
        signal,
      ),
      /Admin access is required/,
    )
  }
})
test('Real audit uses authorized read endpoints, forwards filters and abort signal, and never returns Demo events', async () => {
  const original = globalThis.fetch
  const signal = new AbortController().signal
  const real = createAdminAuditService({ ...session, mode: 'real', accessToken: 'test-only-token' })
  const timestamp = '2026-11-29T09:00:00Z'
  const event = {
    id: 'real-event',
    title: 'Profile updated',
    code: 'ProfileUpdated',
    category: 'accounts',
    outcome: 'succeeded',
    actorDisplay: 'Account',
    actorRoles: 'Admin',
    occurredAtUtc: timestamp,
  }
  let status = 200
  const requests: URL[] = []
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input), 'http://test.invalid')
    requests.push(url)
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer test-only-token')
    assert.equal(init?.signal, signal)
    assert.equal(init?.cache, 'no-store')
    return Response.json(
      url.pathname.endsWith('/real-event')
        ? { event, changedFields: ['fullName'] }
        : { items: [event], total: 6, page: 2, pageSize: 5, asOfUtc: timestamp },
      { status },
    )
  }
  try {
    const view = {
      filters: { ...emptyAuditFilters, search: 'Profile & account', type: 'accounts' as const },
      page: 2,
      selectedId: null,
      asOfUtc: timestamp,
    }
    const list = await real.list(view, signal)
    assert.deepEqual([list.total, list.page, list.items[0].outcome], [6, 2, 'succeeded'])
    assert.equal(requests[0].pathname, '/api/admin/audit-events')
    assert.equal(requests[0].searchParams.get('search'), view.filters.search)
    assert.equal(requests[0].searchParams.get('category'), 'accounts')
    assert.equal(requests[0].searchParams.get('asOfUtc'), timestamp)
    assert.deepEqual((await real.get('real-event', signal)).changedFields, ['fullName'])
    status = 401
    await assert.rejects(real.list(view, signal), { kind: 'authentication' })
    status = 403
    await assert.rejects(real.get('real-event', signal), { kind: 'authorization' })
    status = 503
    await assert.rejects(real.list(view, signal), /Audit records could not be loaded/)
  } finally {
    globalThis.fetch = original
  }
})
test('Real audit lists and details A05 access events with field names only', async () => {
  const original = globalThis.fetch
  const signal = new AbortController().signal
  const real = createAdminAuditService({ ...session, mode: 'real', accessToken: 'test-only-token' })
  const timestamp = '2026-12-13T09:00:00Z'
  const event = {
    id: 'role-event',
    title: 'Role permission settings changed',
    code: 'AdminRolePermissionsChanged',
    category: 'access',
    outcome: 'succeeded',
    actorDisplay: 'Account',
    actorRoles: 'Admin',
    occurredAtUtc: timestamp,
    targetType: 'IdentityRole',
    targetId: 'BranchStaff',
  }
  globalThis.fetch = async (input, init) => {
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer test-only-token')
    const url = new URL(String(input), 'http://test.invalid')
    if (url.pathname.endsWith('/role-event'))
      return Response.json({ event, changedFields: ['permissions'] })
    return Response.json({ items: [event], total: 1, page: 1, pageSize: 5, asOfUtc: timestamp })
  }
  try {
    const view = {
      filters: { ...emptyAuditFilters, type: 'access' as const },
      page: 1,
      selectedId: null,
    }
    const page = await real.list(view, signal)
    assert.equal(page.items[0].type, 'access')
    assert.equal(page.items[0].action, 'AdminRolePermissionsChanged')
    assert.deepEqual((await real.get('role-event', signal)).changedFields, ['permissions'])
  } finally {
    globalThis.fetch = original
  }
})
test('audit reads and searches do not capture or alter Settings, Locations or Reports operations', async () => {
  const locations = createAdminLocationService(session),
    reports = createAdminReportService(session, locations),
    settings = createAdminSettingsService(session, 'light')
  const before = await createAdminAuditService(session).getEvents(),
    initialLocations = await locations.getLocations()
  const profile = await settings.getSettings()
  profile.profile.fullName = 'Fictional updated admin'
  await settings.saveSettings(profile)
  await reports.getReport(emptyReportFilters)
  filtered({ search: 'metadata' })
  assert.deepEqual(await locations.getLocations(), initialLocations)
  assert.deepEqual(await createAdminAuditService(session).getEvents(), before)
})
test('A09 exact hash route coexists with every Admin route and rejects unknown variants', () => {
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
    '#/admin/audit',
    '#/admin/audit-logs/1',
    '#/admin/audit-logs?admin=true',
    '#/admin/Audit-logs',
  ])
    assert.equal(parseAdminPage(hash), 'dashboard')
})
test('all A09 SVGs exist locally with their native root dimensions', async () => {
  for (const pair of Object.values(adminAuditAssets))
    for (const asset of Object.values(pair)) {
      const url = new URL(`../public${asset.src}`, import.meta.url),
        root = (await readFile(url, 'utf8')).match(/<svg\b[^>]*>/)?.[0]
      assert.ok((await stat(url)).size > 100)
      assert.ok(root)
      assert.match(root, new RegExp(`width="${asset.width}"`))
      assert.match(root, new RegExp(`height="${asset.height}"`))
    }
})
